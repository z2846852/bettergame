#!/usr/bin/env python3
"""Check all shipped Virus audio files without opening an Android game or the network."""
import argparse
import hashlib
import json
import math
import subprocess
from pathlib import Path

import numpy as np


def probe(ffprobe, path):
    return json.loads(subprocess.check_output([ffprobe,"-v","error","-select_streams","a:0",
               "-show_entries","stream=codec_name,channels,sample_rate:format=duration",
               "-of","json",str(path)]))


def inspect_audio(ffmpeg, path):
    raw=subprocess.check_output([ffmpeg,"-v","error","-i",str(path),"-vn",
                                  "-f","f32le","-acodec","pcm_f32le","-"])
    x=np.frombuffer(raw,"<f4").reshape(-1,2)
    if not len(x) or not np.isfinite(x).all():
        raise ValueError(f"{path.name}: empty/nonfinite audio")
    peak=float(np.abs(x).max())
    rms=float(np.sqrt(np.mean(np.square(x))))
    return x,peak,rms


def run(root, ffprobe, ffmpeg):
    spec=json.loads((root/"audio_manifest.json").read_text(encoding="utf-8"))
    scores=spec["scores"];cues=spec["cues"]
    assert {row["file"] for row in scores}==(
        {f"sector_{i:02}.ogg" for i in range(1,6)}|{f"boss_{i:02}.ogg" for i in range(1,9)})
    assert {row["file"] for row in cues}==(
        {f"boss_{i:02}_arrive.wav" for i in range(1,9)}|{"launch.wav","chain_reward.wav"})
    rows=scores+cues
    assert {p.name for p in root.iterdir()}=={r["file"] for r in rows}|{"audio_manifest.json"}
    hashes=set(); acoustics=set()
    totals=0; scores_duration=0; max_peak=0; min_rms=1
    for row in rows:
        path=root/row["file"]; binary=path.read_bytes()
        digest=hashlib.sha256(binary).hexdigest()
        assert digest==row["sha256"] and digest not in hashes and len(binary)==row["bytes"],path
        hashes.add(digest); totals+=len(binary)
        meta=probe(ffprobe,path)
        stream=meta["streams"][0]
        score=path.suffix==".ogg"
        assert stream["codec_name"]==("vorbis" if score else "pcm_s16le"),path
        assert stream["channels"]==2 and stream["sample_rate"]=="44100",path
        assert abs(float(meta["format"]["duration"])-row["seconds"])<.05,path
        x,peak,rms=inspect_audio(ffmpeg,path)
        assert peak<.95 and .022<rms<.50, (path,peak,rms)
        ac=hashlib.sha256(x.tobytes()).hexdigest()
        assert ac not in acoustics,path; acoustics.add(ac)
        max_peak=max(max_peak,peak);min_rms=min(min_rms,rms)
        if score:
            scores_duration+=row["seconds"]
            assert 55.0 < row["seconds"] < 160.0,path
            # Verify intro, development and ending contain nontrivial signal and do not simply loop copied PCM.
            window=4*44100
            mid=len(x)//2
            chunks=[x[:window],x[mid:mid+window],x[-window:]]
            assert all(float(np.sqrt(np.mean(np.square(s))))>.018 for s in chunks),path
            assert all(not np.array_equal(a,b) for a,b in zip(chunks,chunks[1:])),path
            assert np.max(np.abs(x[:40]))<.036 and np.max(np.abs(x[-40:]))<.036,path
        else:
            assert .25<row["seconds"]<1 and len(binary)<256000,path
        print(f"{path.name}: {row['seconds']:.3f}s | {20*math.log10(peak):.2f} dBFS peak | "
              f"{20*math.log10(rms):.2f} dBFS RMS")
    # Conservative mixed-signal bound for each authored short cue + a fully ducked soundtrack.
    # This is not a bound for Android's entire SoundPool when several existing SFX overlap.
    cue_ceiling=max(10**(row["peak_dbfs"]/20) for row in cues)
    assert cue_ceiling*.85 + max_peak*.51*.29 < .70
    print(json.dumps({"decoded_scores":len(scores),"decoded_cues":len(cues),
          "distinct_audio_fingerprints":len(acoustics),"score_seconds":round(scores_duration,2),
          "media_bytes":totals,"worst_decoded_peak_dbfs":round(20*math.log10(max_peak),2),
          "quietest_rms_dbfs":round(20*math.log10(min_rms),2)},indent=2))


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--assets",type=Path,required=True)
    p.add_argument("--ffprobe",default="ffprobe")
    p.add_argument("--ffmpeg",default="ffmpeg")
    ns=p.parse_args()
    run(ns.assets,ns.ffprobe,ns.ffmpeg)
