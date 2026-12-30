#!/usr/bin/env python3
"""Build APK-to-APK rolling-block deltas; no APK modifications or re-signing.

Target is the *exact signed* release APK. The client copies ranges from the
installed base.apk, inflates literal bytes, validates the complete new SHA256,
and asks Android to install the reconstructed signed APK. Missing old versions
fall back to a complete download.

Format: BTDPAT01 + old_size:u64 + new_size:u64 + old_sha:32 + new_sha:32;
records C(offset:u64,length:u32), L(raw_len:u32,zip_len:u32,zlib bytes), E.
All integers are network byte order. No mutable or executable patches.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import json
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile
import zipfile
import zlib

MAGIC=b"BTDPAT01"
BLOCK=4096
MOD=65521
MAX_LITERAL=1<<20
MAX_COPY=(1<<31)-1
MAX_PATCH_RATIO=0.85
BULK_MIN_BYTES=64*1024*1024
BULK_ASSET_PATHS=("assets/virus/archive/","assets/virus/campaign/","assets/virus/reuse/")
PREFIX="Game-from-v0.6."
# Keep this known installed version covered even after it leaves the rolling window.
# Digest is the actual published v0.6.24 signed APK, not a locally rebuilt APK.
REQUIRED_BASES={}

def sha(data):
    return hashlib.sha256(data).hexdigest()

def bulk_asset_size(path):
    # Use compressed sizes: raw raster/WAV dimensions do not predict APK downloads.
    with zipfile.ZipFile(path) as apk:
        return sum(entry.compress_size for entry in apk.infolist()
                   if entry.filename.startswith(BULK_ASSET_PATHS))


def use_full_for_bulk_migration(old_size,target_size,bulk_size):
    # A legacy sub-12.5%-sized APK cannot already contain this new offline library.
    # When it is >=75% of a large target, skip generating many near-full deltas.
    # Upgrades within the full edition and explicitly required bases are unchanged.
    return (target_size >= BULK_MIN_BYTES and 0 < old_size*8 <= target_size
            and bulk_size*4 >= target_size*3)


def patch_bytes(old,new):
    """Find aligned old 4KiB blocks at arbitrary new offsets (rsync style).
    A rolling checksum discovers shifts; exact byte comparison rejects hash
    collisions. Unmatched data gets separately zlib-compressed.
    """
    lookup={}
    for off in range(0,len(old)-BLOCK+1,BLOCK):
        key=zlib.adler32(old[off:off+BLOCK])
        offsets=lookup.setdefault(key,[])
        if len(offsets)<8:offsets.append(off)
    result=bytearray(MAGIC+struct.pack(">QQ",len(old),len(new))+
                     bytes.fromhex(sha(old))+bytes.fromhex(sha(new)))
    literal=bytearray()
    def flush():
        if not literal:return
        zipped=zlib.compress(bytes(literal),level=9)
        result.extend(b"L"+struct.pack(">II",len(literal),len(zipped))+zipped)
        literal.clear()
    pos=0
    if len(new)>=BLOCK:
        checksum=zlib.adler32(new[:BLOCK])
    while pos<len(new):
        found=-1
        if pos+BLOCK<=len(new):
            for off in lookup.get(checksum,()):
                if old[off:off+BLOCK]==new[pos:pos+BLOCK]:
                    found=off
                    break
        if found>=0:
            flush()
            count=BLOCK
            max_length=min(len(old)-found,len(new)-pos,MAX_COPY)
            # Avoid a potentially quadratic byte-by-byte growth operation.
            while count<max_length:
                step=min(32768,max_length-count)
                if old[found+count:found+count+step]!=new[pos+count:pos+count+step]:
                    break
                count+=step
            # Extend partial last block efficiently when the first blocks align.
            if count<max_length:
                chunk=min(32768,max_length-count)
                a=old[found+count:found+count+chunk]
                b=new[pos+count:pos+count+chunk]
                for i,(x,y) in enumerate(zip(a,b)):
                    if x!=y:break
                else:i=chunk
                count+=i
            result.extend(b"C"+struct.pack(">QI",found,count))
            pos+=count
            if pos+BLOCK<=len(new):checksum=zlib.adler32(new[pos:pos+BLOCK])
        else:
            literal.append(new[pos])
            pos+=1
            if len(literal)>=MAX_LITERAL:flush()
            if pos+BLOCK<=len(new):
                # Initial Adler checksum seed=1; rolling Adler uses A' - 1.
                a=checksum&0xffff;b=(checksum>>16)&0xffff
                old_byte=new[pos-1];new_byte=new[pos+BLOCK-1]
                a=(a-old_byte+new_byte)%MOD
                b=(b+a-1-BLOCK*old_byte)%MOD
                checksum=(b<<16)|a
    flush()
    result.extend(b"E")
    return bytes(result)

def apply_patch(old,patch):
    """Strict offline reference; existing installed APK and signed target remain immutable."""
    def require(ok, why):
        if not ok:
            raise ValueError(why)
    require(len(patch)>=89 and patch.startswith(MAGIC), "invalid header")
    old_size,new_size=struct.unpack_from(">QQ",patch,8)
    require(len(old)==old_size and sha(old)==patch[24:56].hex(), "wrong base")
    wanted=patch[56:88].hex()
    result=bytearray();p=88
    while True:
        require(p<len(patch), "missing END")
        code=patch[p:p+1];p+=1
        if code==b"E":break
        if code==b"C":
            require(p+12<=len(patch), "truncated copy")
            off,count=struct.unpack_from(">QI",patch,p);p+=12
            require(off+count<=len(old) and 0<count<=new_size-len(result), "invalid copy")
            result.extend(old[off:off+count])
        elif code==b"L":
            require(p+8<=len(patch), "truncated literal header")
            raw,zipped=struct.unpack_from(">II",patch,p);p+=8
            require(0<raw<=min(MAX_LITERAL,new_size-len(result)) and 0<zipped<=MAX_LITERAL+4096, "invalid literal")
            require(p+zipped<=len(patch), "truncated literal payload")
            decoder=zlib.decompressobj()
            payload=decoder.decompress(patch[p:p+zipped],raw+1);p+=zipped
            require(decoder.eof and not decoder.unused_data and not decoder.unconsumed_tail and len(payload)==raw, "invalid literal stream")
            result.extend(payload)
        else:raise ValueError(f"invalid instruction: {code!r}")
    require(p==len(patch) and len(result)==new_size and sha(result)==wanted, "invalid target or trailing bytes")
    return bytes(result)

def gh(*args,check=True):
    return subprocess.run(["gh",*args],check=check,capture_output=True,text=True)

def previous_releases(new_version,limit):
    raw=gh("release","list","--limit","80","--json","tagName,isDraft,isPrerelease")
    found=[]
    for entry in json.loads(raw.stdout):
        name=entry.get("tagName","")
        if entry.get("isDraft") or entry.get("isPrerelease") or not name.startswith("v0.6."):
            continue
        try:old_version=int(name[5:])
        except ValueError:continue
        if 0<old_version<new_version:found.append((old_version,name))
    selected=sorted(set(found),reverse=True)[:limit]
    for version in REQUIRED_BASES:
        if version>=new_version:continue
        item=(version,f"v0.6.{version}")
        if item not in found:
            raise RuntimeError(f"Required compatibility base {item[1]} is unavailable")
        if item not in selected:selected.append(item)
    return selected

def verify_java_decoder(old_file,patch_file,target_digest,tmp):
    """Run the exact production Java decoder used by v0.6.24 (same source blob).
    Python round-trip alone does not establish legacy Android decoder compatibility.
    """
    harness=Path(tmp)/"DeltaCompatibility.java"
    harness.write_text("""package com.z2846852.better;
import java.io.File;
public final class DeltaCompatibility {
    public static void main(String[] args) throws Exception {
        File result = new File(args[2]);
        ApkDeltaPatch.apply(new File(args[0]),new File(args[1]),result);
        String actual=ApkDeltaPatch.sha256(result);
        if(!actual.equals(args[3])) throw new AssertionError("SHA256: "+actual);
        System.out.println("Legacy Java decoder verified SHA256 "+actual);
    }
}
""",encoding="utf-8")
    decoder=Path(__file__).resolve().parents[1]/"app/src/main/java/com/z2846852/better/ApkDeltaPatch.java"
    classes=Path(tmp)/"classes"
    classes.mkdir()
    subprocess.run(["javac","-d",str(classes),str(decoder),str(harness)],check=True)
    subprocess.run(["java","-cp",str(classes),"com.z2846852.better.DeltaCompatibility",
                    str(old_file),str(patch_file),str(Path(tmp)/"restored.apk"),target_digest],check=True)

def build_all(target,new_version,output,max_versions=10):
    output.mkdir(parents=True,exist_ok=True)
    target_bytes=target.read_bytes()
    target_digest=sha(target_bytes)
    bulk_size=bulk_asset_size(target)
    manifest={
        "schema":1,"target_version_code":new_version,
        "target_size":len(target_bytes),"target_sha256":target_digest,
        "apk_asset":"better-game-lab.apk","patches":[]
    }
    previous=previous_releases(new_version,max_versions)
    def one(entry):
        old_version,tag=entry
        with tempfile.TemporaryDirectory(prefix=f"btold-{old_version}-") as tmp:
            proc=gh("release","download",tag,"--pattern","better-game-lab.apk",
                    "--dir",tmp,check=False)
            if proc.returncode!=0:
                print(f"Skip {tag}: full APK asset unavailable: {proc.stderr[:150]}",flush=True)
                return None
            old_file=Path(tmp)/"better-game-lab.apk"
            if not old_file.is_file():return None
            if (old_version not in REQUIRED_BASES
                    and use_full_for_bulk_migration(old_file.stat().st_size,len(target_bytes),bulk_size)):
                print(f"Skip {tag}: original full offline transfer preferred",flush=True)
                return None
            old=old_file.read_bytes()
            old_digest=sha(old)
            if old_version in REQUIRED_BASES and old_digest!=REQUIRED_BASES[old_version]:
                raise RuntimeError(f"Required base {tag} SHA256 changed: {old_digest}")
            patch=patch_bytes(old,target_bytes)
            if len(patch)>=int(len(target_bytes)*MAX_PATCH_RATIO):
                print(f"Skip {tag}: delta {len(patch)} not worthwhile",flush=True)
                return None
            # Every produced patch is round-trip-checked against the signed APK.
            if apply_patch(old,patch)!=target_bytes:
                raise RuntimeError("Delta roundtrip failed for "+tag)
            name=f"{PREFIX}{old_version}.btpatch"
            patch_file=output/name
            patch_file.write_bytes(patch)
            if True:
                verify_java_decoder(old_file,patch_file,target_digest,tmp)
                print(f"Required base {tag} SHA256 {old_digest}; legacy Java round-trip PASS",flush=True)
            print(f"Delta {tag}->{new_version}: {len(patch):,} B "
                  f"(full {len(target_bytes):,} B)",flush=True)
            return dict(from_version_code=old_version,from_sha256=sha(old),
                        asset=name,patch_sha256=sha(patch),bytes=len(patch))
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures=[pool.submit(one,item) for item in previous]
        for f in as_completed(futures):
            value=f.result()
            if value is not None:manifest["patches"].append(value)
    emitted={p["from_version_code"] for p in manifest["patches"]}
    missing={v for v in REQUIRED_BASES if v<new_version}-emitted
    if missing:
        raise RuntimeError(f"Required direct upgrade patch missing: {sorted(missing)}")
    manifest["patches"].sort(key=lambda e:e["from_version_code"])
    (output/"Game-updates.json").write_text(
        json.dumps(manifest,separators=(",",":"),sort_keys=True),encoding="utf-8")
    print(f"APK delta manifest: {len(manifest['patches'])} direct upgrades, "
          f"target {target_digest[:16]}...",flush=True)
    return manifest

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--target",type=Path,required=True)
    parser.add_argument("--version",type=int,required=True)
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--max-versions",type=int,default=10)
    a=parser.parse_args()
    build_all(a.target,a.version,a.output,a.max_versions)

if __name__=="__main__":main()
