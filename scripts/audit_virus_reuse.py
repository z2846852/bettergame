#!/usr/bin/env python3
"""Verify the shipped live-game pack and emit a per-asset battle route index.

Paths are the finite range of the production selectors, not a scan of whatever
happens to be copied into assets. Native tests/screenshots are separate checks.
The previous optional archive and its videos are outside this namespace.
"""
import argparse
from collections import Counter
import json
from hashlib import sha256
from pathlib import Path
import zipfile

ROOT = "assets/virus/reuse/"
SECTORS = 5
ROLES = ("basic", "fast", "heavy", "split", "healer", "shield", "explosive", "", "summoner")
FX = {
    0: "ordinary destruction burst", 2: "progress and tactical particles",
    3: "basic-shot muzzle", 5: "gravity/relay field", 6: "frost/relay field",
    7: "fire boost", 8: "shield pulse", 10: "wing/boost", 11: "combo or active skill",
    12: "spread", 13: "missile launch", 14: "laser beam", 15: "chain arc",
    16: "gravity launch", 17: "frost launch", 18: "fission launch",
    19: "turret", 20: "blade", 21: "missile collision", 22: "fission collision",
    23: "shield break", 24: "boss rupture",
}
CUES = ("shot", "hit", "pop", "split", "crit", "shield", "dodge", "break",
        "wave", "reward", "spread", "missile", "laser", "chain", "gravity",
        "frost", "fission", "turret", "blade")
METADATA = {"actors/atlas.json", "fx/catalog.json", "audio/manifest.json",
            "arena/manifest.json", "arena/catalog.json"}

def expected():
    entries = {}
    for scene in range(32):
        levels = [lv for lv in range(1,151) if (lv<=8 or lv%4!=0)
            and (((lv-1)%8)*4+(lv-1)//8)%32==scene]
        assert len(levels) >= 2
        for plane in ("depth", "rim"):
            entries[f"arena/field-{scene}-{plane}.webp"] = {
                "trigger": f"{plane} plane drawn on every battle frame",
                "normal_levels": levels,
            }
    for kind, role in enumerate(ROLES):
        if role:
            entries[f"actors/enemy-{kind}.webp"] = {
                "trigger": f"live {role} enemy while moving/taking hits"}
    for kind in range(8):
        for phase in range(2):
            entries[f"actors/boss-{kind}-{phase}.webp"] = {
                "trigger": f"live boss kind {kind}, phase {phase}"}
    for skin in range(4):
        for boosted in range(2):
            entries[f"actors/ship-{skin}-{boosted}.webp"] = {
                "trigger": f"player's selectable ship {skin}, fire boost {'active' if boosted else 'inactive'}"}
    for kind, label in FX.items():
        for variant in range(2):
            entries[f"fx/fx-{kind:02d}-{variant}.webp"] = {
                "trigger": label, "stage_variant": "odd" if variant==0 else "even"}
    for sector in range(1,SECTORS+1):
        for variant in "abc":
            entries[f"audio/sector_{sector:02d}_{variant}.ogg"] = {
                "trigger": f"ordinary live battle loop in sector {sector}, repeatable arrangement {variant}"}
    for kind in range(1,9):
        entries[f"audio/boss_{kind:02d}.ogg"] = {
            "trigger": f"live boss {kind}, recurring new-score rotation"}
    for family in CUES:
        trigger = "shield skill activation" if family=="shield" else family
        for i in range(1,4):
            entries[f"audio/{family}_{i}.wav"] = {
                "trigger": f"{trigger} event, voice {i} of repeated cue rotation"}
    return entries

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    source=parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--apk",type=Path)
    source.add_argument("--repo",type=Path)
    parser.add_argument("--output",type=Path)
    parser.add_argument("--min-mb",type=float,default=90.)
    parser.add_argument("--max-mb",type=float,default=108.)
    args=parser.parse_args()
    errors=[]
    routes=expected()
    if args.apk:
        arc=zipfile.ZipFile(args.apk)
        names=[z.filename[len(ROOT):] for z in arc.infolist() if not z.is_dir() and z.filename.startswith(ROOT)]
        for name, count in Counter(names).items():
            if count!=1:
                errors.append(f"duplicate zip member: {name}")
        def load(name):
            info=arc.getinfo(ROOT+name)
            if name.endswith((".ogg",".wav")) and info.compress_type!=zipfile.ZIP_STORED:
                errors.append(f"asset must be stored for Android file-descriptor playback: {name}")
            return arc.read(info),info.compress_size
    else:
        directory=args.repo/"app/src/main"/ROOT
        names=[f.relative_to(directory).as_posix() for f in directory.rglob("*") if f.is_file()]
        def load(name):
            data=(directory/name).read_bytes()
            return data,len(data)
    present=set(names)
    missing=set(routes)-present
    extra=present-set(routes)-METADATA
    errors.extend("missing route payload: "+f for f in sorted(missing))
    errors.extend("unrouted asset or unexpected file: "+f for f in sorted(extra))
    fingerprints={}
    size_by_category=Counter()
    for path in sorted(present & routes.keys()):
        data, compressed=load(path)
        # Low-level container check. Platform decoder/runtime smoke testing is independent.
        ext=Path(path).suffix
        valid = ((ext==".webp" and data[:4]==b"RIFF" and data[8:12]==b"WEBP")
                 or (ext==".wav" and data[:4]==b"RIFF" and data[8:12]==b"WAVE")
                 or (ext==".ogg" and data.startswith(b"OggS")))
        if not valid:
            errors.append(f"unexpected media type: {path}")
        if len(data)>8_000_000:
            errors.append(f"oversized single reusable payload: {path}")
        digest=sha256(data).hexdigest()
        if digest in fingerprints:
            errors.append(f"duplicate media bytes: {path} = {fingerprints[digest]}")
        fingerprints[digest]=path
        routes[path].update({"source_bytes":len(data),"apk_payload_bytes":compressed if args.apk else None})
        size_by_category[path.split("/")[0]]+=compressed
    for name in sorted(present& METADATA):
        body,_=load(name)
        try:
            if len(body)>180_000:
                raise ValueError("unusually large manifest")
            json.loads(body)
        except (ValueError,TypeError) as err:
            errors.append(f"{name}: {err}")
    if args.apk:
        arc.close()
    total=sum(size_by_category.values())
    if not args.min_mb*1_000_000<=total<=args.max_mb*1_000_000:
        errors.append(f"live content {total} bytes outside approximate budget [{args.min_mb},{args.max_mb}] MB")
    report={"accounting":"APK ZIP entry compressed media bytes" if args.apk else "source media bytes",
            "live_assets":len(present&routes.keys()),"live_payload_bytes":total,
            "by_category_bytes":dict(size_by_category),"no_new_video":not any(Path(name).suffix in {".mp4",".webm"} for name in names),
            "errors":errors,"routes":routes}
    if args.output:
        args.output.write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({k:v for k,v in report.items() if k!="routes"},indent=2))
    return bool(errors)

if __name__=="__main__":
    raise SystemExit(main())
