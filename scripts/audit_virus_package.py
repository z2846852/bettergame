"""Audit the real APK ZIP or Android packaged-assets tree without modifying inputs."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import struct
import subprocess
import sys
import zipfile

STILL = {".png", ".jpg", ".jpeg", ".webp", ".apng", ".gif"}
AUDIO = {".wav", ".ogg", ".mp3", ".opus", ".flac", ".m4a", ".aac"}
VIDEO = {".webm", ".mp4"}
MEDIA = STILL | AUDIO | VIDEO

def media_check(entry_name, data, ffmpeg):
    ext = PurePosixPath(entry_name).suffix.lower()
    if ext in STILL:
        from PIL import Image, ImageStat
        with Image.open(BytesIO(data)) as img:
            width, height = img.size
            frames = getattr(img, "n_frames", 1)
            if width * height > 16_000_000:
                raise ValueError(f"{width}x{height} exceeds single-frame audit cap")
            if frames > 300:
                raise ValueError(f"{frames} frames exceeds per-file audit cap")
            for i in range(frames):
                img.seek(i)
                img.load()
            img.seek(0)
            probe = img.convert("RGBA")
            probe.thumbnail((64,64))
            colors = probe.getcolors(4096)
            info = {"dimensions": [width,height], "frames": frames, "max_rgba_pixels_bytes": width*height*4,
                    "distinct_thumbnail_colors": len(colors) if colors is not None else ">4096"}
            return info
    if ext in AUDIO:
        if not ffmpeg:
            raise RuntimeError("ffmpeg required to validate audio payload")
        p = subprocess.run([ffmpeg, "-nostdin", "-v", "error", "-err_detect", "explode", "-xerror",
                            "-i", "pipe:0", "-map", "0:a:0", "-ac", "1", "-ar", "16000",
                            "-c:a", "pcm_s16le", "-f", "s16le", "pipe:1"],
                           input=data, capture_output=True, timeout=100)
        if p.returncode or not p.stdout:
            raise ValueError(f"audio decoding failed: {p.stderr[:320].decode('utf-8','replace')}")
        samples = memoryview(p.stdout).cast("h")
        peak = max(abs(x) for x in samples)
        saturated = sum(abs(x) >= 32767 for x in samples)
        if peak == 0:
            raise ValueError("fully silent decoded audio")
        return {"decoded_seconds": round(len(samples)/16000,3), "mono_peak_16bit": peak,
                "mono_saturation_samples": saturated}
    if ext in VIDEO:
        if not ffmpeg:
            raise RuntimeError("ffmpeg required to validate video payload")
        p = subprocess.run([ffmpeg, "-nostdin", "-v", "error", "-err_detect", "explode", "-xerror",
                            "-threads", "2", "-i", "pipe:0", "-map", "0:v:0", "-an", "-f", "null", "-"],
                           input=data, capture_output=True, timeout=100)
        if p.returncode:
            raise ValueError(f"video decoding failed: {p.stderr[:320].decode('utf-8','replace')}")
        return {"decoded_video": True}
    return None

def main():
    ps = argparse.ArgumentParser(description=__doc__)
    source = ps.add_mutually_exclusive_group(required=True)
    source.add_argument("--apk", type=Path)
    source.add_argument("--repo", type=Path, help="directory with app/src/main")
    ps.add_argument("--prefix", action="append", default=[], help="APK logical prefix, repeatable; default assets/virus/")
    ps.add_argument("--decode", action="store_true", help="decode every selected media file; needs Pillow for images and ffmpeg on PATH for audio/video")
    ps.add_argument("--require-campaign", action="store_true", help="require the archive, briefing and audio manifests and verify all packaged asset paths")
    ps.add_argument("--limit", type=int, default=0, help="optionally decode at most this many files for a development precheck")
    ps.add_argument("--min-apk-mb", type=float)
    ps.add_argument("--max-apk-mb", type=float)
    ps.add_argument("--output", type=Path)
    ps.add_argument("--workers", type=int, default=4)
    a = ps.parse_args()
    prefixes = a.prefix or ["assets/virus/"]
    ffmpeg = shutil.which("ffmpeg")
    errors = []
    archive = None
    bytes_apk = None
    groups = defaultdict(lambda: {"entries":0, "source_bytes":0, "zip_payload_bytes":0, "zip_stored_entries":0})
    fingerprints = defaultdict(list)
    manifest_missing = []
    global_stats = {}
    if a.apk:
        bytes_apk = a.apk.stat().st_size
        archive = zipfile.ZipFile(a.apk)
        seen = Counter(i.filename for i in archive.infolist())
        repeated = [k for k,v in seen.items() if v>1]
        if repeated:
            errors.append(f"{len(repeated)} duplicate APK member names")
        invalid = [p for p in seen if p.startswith("/") or ".." in PurePosixPath(p).parts or "\\" in p]
        if invalid:
            errors.append(f"{len(invalid)} invalid archive paths")
        crc_bad = archive.testzip()
        if crc_bad:
            errors.append(f"CRC mismatch: {crc_bad}")
        manifest_missing = [k for k in ("AndroidManifest.xml", "classes.dex", "resources.arsc") if k not in seen]
        if manifest_missing:
            errors.append("missing Android install entries: " + ", ".join(manifest_missing))
        allfiles = {e.filename:(e.file_size, e.compress_size, e) for e in archive.infolist() if not e.is_dir()}
        if a.min_apk_mb is not None and bytes_apk < a.min_apk_mb*1_000_000:
            errors.append(f"APK below {a.min_apk_mb} decimal MB")
        if a.max_apk_mb is not None and bytes_apk > a.max_apk_mb*1_000_000:
            errors.append(f"APK exceeds {a.max_apk_mb} decimal MB")
        read = archive.read
        global_stats = {"apk_bytes":bytes_apk, "apk_decimal_mb":round(bytes_apk/1_000_000,3),
                        "apk_mib":round(bytes_apk/2**20,3), "apk_sha256":sha256(a.apk.read_bytes()).hexdigest(),
                        "crc_pass": crc_bad is None, "duplicate_member_names": repeated}
    else:
        root = a.repo / "app" / "src" / "main"
        paths = {q.relative_to(root).as_posix():q for group in ("assets/virus","res") for q in (root/group).rglob("*") if q.is_file()}
        allfiles = {name:(q.stat().st_size,None,q) for name,q in paths.items()}
        read = Path.read_bytes
    data = [(name, src, compressed, ref) for name,(src,compressed,ref) in sorted(allfiles.items())
            if any(name.startswith(p) for p in prefixes)]
    if not data:
        errors.append("no matching assets")
    for name,src,compressed,ref in data:
        parts = name.split("/")
        key = "/".join(parts[:(4 if len(parts) >= 5 else len(parts)-1)])
        g = groups[key]
        g["entries"] += 1
        g["source_bytes"] += src
        g["zip_payload_bytes"] += compressed or 0
        if archive and ref.compress_type == zipfile.ZIP_STORED: g["zip_stored_entries"] += 1
        if archive and PurePosixPath(name).suffix.lower() in {".ogg", ".mp4"} and name.startswith(("assets/virus/archive/briefings/", "assets/virus/campaign/audio/")) and ref.compress_type != zipfile.ZIP_STORED: errors.append(f"{name}: must be stored for AssetFileDescriptor playback")
    to_decode = [(name,ref) for name,_,__,ref in data if PurePosixPath(name).suffix.lower() in MEDIA]
    if a.limit:
        to_decode = to_decode[:a.limit]
    def worker(x):
        name,ref = x
        try:
            # Hash/decode in parallel, but never share a seekable APK file handle.
            # Some runner Python builds otherwise produce concurrent CRC/overlap
            # failures even when the ordinary sequential CRC and manifests pass.
            if a.apk:
                with zipfile.ZipFile(a.apk) as independent:
                    body = independent.read(name)
            else:
                body = read(ref)
            digest = sha256(body).hexdigest()
            return name, digest, media_check(name, body, ffmpeg) if a.decode else {}, None
        except Exception as e:
            return name,None,None,str(e)
    detail = {}
    with ThreadPoolExecutor(max_workers=a.workers) as pool:
        for name,digest,info,error in pool.map(worker,to_decode):
            if error is not None:
                errors.append(f"{name}: {error}")
            else:
                fingerprints[digest].append(name)
                detail[name] = info
    required = ("assets/virus/archive/manifest.json",
                "assets/virus/archive/briefings/manifest.json",
                "assets/virus/campaign/audio/audio_manifest.json")
    verified_manifests = {}
    def manifest_records(obj):
        if isinstance(obj, dict):
            if isinstance(obj.get("file"), str):
                yield obj
            else:
                for v in obj.values():
                    yield from manifest_records(v)
        elif isinstance(obj, list):
            for v in obj:
                yield from manifest_records(v)
    for logical in required:
        if logical not in allfiles:
            if a.require_campaign: errors.append(f"{logical}: missing campaign manifest")
            continue
        try:
            manifest = json.loads(read(allfiles[logical][2]).decode("utf-8-sig"))
            count = 0
            keys = set()
            for item in manifest_records(manifest):
                name = (PurePosixPath(logical).parent / item["file"]).as_posix()
                if not name.startswith(str(PurePosixPath(logical).parent)+"/") or ".." in PurePosixPath(name).parts:
                    errors.append(f"{logical}: unsafe asset path {item['file']}")
                    continue
                if name in keys:
                    errors.append(f"{logical}: duplicate listed asset {name}")
                    continue
                keys.add(name)
                if name not in allfiles:
                    errors.append(f"{logical}: missing asset {name}")
                    continue
                size, compressed, ref = allfiles[name]
                if "bytes" in item and item["bytes"] != size:
                    errors.append(f"{logical}: size mismatch for {name} ({size} != {item['bytes']})")
                if "sha256" in item and sha256(read(ref)).hexdigest() != item["sha256"].lower():
                    errors.append(f"{logical}: fingerprint mismatch for {name}")
                count += 1
            if count == 0:
                errors.append(f"{logical}: no declared assets")
            verified_manifests[logical] = count
        except (OSError,ValueError,TypeError) as err:
            errors.append(f"{logical}: invalid manifest: {err}")
    if archive:
        archive.close()
    dupes = sorted((v for v in fingerprints.values() if len(v)>1),key=len,reverse=True)
    if a.require_campaign:
        origins=("assets/virus/archive/","assets/virus/campaign/")
        for group in dupes:
            authored=[name for name in group if name.startswith(origins)]
            if len(authored)>1:
                errors.append("duplicate new campaign payload: " + ", ".join(authored))
    res = {**global_stats, "source_mode":"apk" if a.apk else "repo", "selected_entries":len(data),
           "selected_source_bytes":sum(x[1] for x in data),
           "selected_zip_payload_bytes":sum(x[2] or 0 for x in data) if a.apk else None,
           "checked_media":len(detail),"decoded_media":len(detail) if a.decode else None,"verified_manifests":verified_manifests, "media_by_extension":dict(Counter(PurePosixPath(p).suffix.lower() for p in detail)),
           "unique_decoded_payloads":len(fingerprints), "identical_payload_groups":dupes, "by_asset_group":dict(groups), "errors":errors,
           "max_rgba_single_frame_bytes":max((d.get("max_rgba_pixels_bytes",0) for d in detail.values()),default=0),
           "total_audio_seconds":round(sum(d.get("decoded_seconds",0) for d in detail.values()),2),
           "details":detail}
    if a.output:
        a.output.write_text(json.dumps(res,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps({k:v for k,v in res.items() if k != "details"},ensure_ascii=True,indent=2))
    return bool(errors)

if __name__ == "__main__":
    sys.exit(main())
