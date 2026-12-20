#!/usr/bin/env python3
"""Check original reusable assets decode, differ acoustically and can stream from a final APK."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import subprocess
from zipfile import ZipFile, ZIP_STORED

import numpy as np


def audit_row(root, row, ffmpeg):
    p=root/row["file"]
    binary=p.read_bytes()
    assert len(binary)==row["bytes"] and hashlib.sha256(binary).hexdigest()==row["sha256"], p
    ogg=p.suffix==".ogg"
    raw=subprocess.check_output([ffmpeg,"-v","error","-nostdin","-i",str(p),"-map","0:a:0","-ac", "2" if ogg else "1","-ar","44100","-f","f32le","-"])
    x=np.frombuffer(raw,"<f4").reshape(-1,2 if ogg else 1)
    elapsed=len(x)/44100
    assert abs(elapsed-row["seconds"])<.06, (p,elapsed,row["seconds"])
    assert np.isfinite(x).all()
    peak=float(np.abs(x).max())
    rms=lambda arr: float(np.sqrt(np.mean(np.square(arr))))
    assert .03<rms(x)<.31 and peak<.95,(p,peak,rms(x))
    if ogg:
        assert 68<elapsed<133,p
        intro=x[:35280]
        assert rms(intro)>.028,(p,rms(intro)) # audible before the first normal spawn
        h=44100*4
        # Every complete 4s segment has real compositional signal. Fingerprints
        # catch copy-loop duration filler within individual track arrangements.
        chunks=[x[i:i+h] for i in range(0,len(x)-h,h)]
        assert all(rms(s)>.032 for s in chunks),(p,min(map(rms,chunks)))
        assert len({hashlib.sha256(s.tobytes()).digest() for s in chunks})==len(chunks),p
        assert max(float(np.max(np.abs(x[:40]))),float(np.max(np.abs(x[-40:]))))<.055,p
    else:
        assert .1<elapsed<.54 and len(binary)<48000,(p,elapsed)
        assert peak*.85+.51*.29*.85<.6,(p,peak) # high-priority individual cue + ducked score
    return hashlib.sha256(raw).hexdigest(),peak

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--assets",type=Path,default=Path(__file__).resolve().parents[1]/"app/src/main/assets/virus/reuse/audio")
    parser.add_argument("--apk",type=Path)
    parser.add_argument("--ffmpeg",default="ffmpeg")
    ns=parser.parse_args()
    manifest=json.loads((ns.assets/"manifest.json").read_text(encoding="utf-8"))
    scores,cues=(manifest[k] for k in ("scores","cues"))
    rows=scores+cues
    assert len(scores)==23 and len(cues)==57
    assert {r["file"] for r in rows}|{"manifest.json"}=={p.name for p in ns.assets.iterdir()}
    with ThreadPoolExecutor(max_workers=3) as pool:
        stats=list(pool.map(lambda row:audit_row(ns.assets,row,ns.ffmpeg), rows))
    assert len({digest for digest,_ in stats})==len(rows)
    apk_bytes=None
    if ns.apk:
        with ZipFile(ns.apk) as z:
            apk_bytes=0
            for row in rows:
                path="assets/virus/reuse/audio/"+row["file"]
                member=z.getinfo(path)
                assert member.compress_type==ZIP_STORED,(path,"APK FD needs ZIP_STORED")
                assert member.file_size==row["bytes"],path
                assert hashlib.sha256(z.read(member)).hexdigest()==row["sha256"],path
                apk_bytes+=member.compress_size
    print(json.dumps({"decoded_original_scores":len(scores),"decoded_original_cues":len(cues),
       "score_minutes":round(sum(r["seconds"] for r in scores)/60,2),
       "bytes":sum(r["bytes"] for r in rows),"apk_media_bytes":apk_bytes,
       "peak_max":round(max(peak for _,peak in stats),3)},indent=2))

if __name__=="__main__":
    main()

