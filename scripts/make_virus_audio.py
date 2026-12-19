#!/usr/bin/env python3
"""Regenerate the original, offline Virus combat sound bank (no external samples).

Run: python scripts/make_virus_audio.py .
Use --check to compare outputs without writing them.
All voices are synthesized from oscillators and deterministic noise. The
existing route, red-ring and boss-arrival samples are deliberately preserved.
"""
from __future__ import annotations

import argparse
import io
import math
import random
import struct
import wave
import zipfile
from pathlib import Path

RATE = 22050
# Event design: cap peak; each layer is onset, length, timbre, start/end Hz, gain.
# Small routine events have intentionally short envelopes and low source peaks.
BANK = {
    "shot": (.32, [(0,.055,"spark",1430,850,.38),(0,.040,"air",1800,1120,.22)]),
    "hit": (.35, [(0,.070,"knock",330,182,.72),(.003,.063,"shard",1280,790,.25)]),
    "pop": (.44, [(0,.128,"knock",350,118,.58),(0,.117,"dust",1500,620,.45),(.019,.100,"glass",940,760,.18)]),
    "split": (.40, [(0,.120,"dust",1900,850,.50),(.038,.115,"spark",940,720,.37),(.064,.115,"spark",1230,980,.32)]),
    "crit": (.52, [(0,.145,"knock",570,195,.57),(0,.128,"shard",2110,1220,.41),(.036,.130,"glass",1320,1710,.35)]),
    "shield": (.55, [(0,.228,"prism",480,760,.48),(.010,.190,"air",340,1270,.47),(.076,.161,"glass",987.767,1050,.42)]),
    "warning": (.53, [(0,.081,"gate",580,430,.67),(.091,.160,"gate",550,400,.65),(.093,.134,"prism",360,290,.27)]),
    "boss": (.64, [(0,.340,"knock",210,78,.88),(0,.280,"dust",1160,355,.62),(.053,.340,"motor",282,116,.51),(.145,.220,"shard",910,540,.31)]),
    "spread": (.43, [(0,.085,"dust",2100,1350,.54),(.018,.082,"spark",1160,880,.39),(.042,.085,"spark",1530,1070,.35)]),
    "missile": (.56, [(0,.104,"motor",210,290,.67),(.012,.128,"air",1080,1750,.56),(.095,.135,"knock",330,104,.38)]),
    "laser": (.53, [(0,.175,"gate",1160,520,.52),(.012,.176,"air",1370,2490,.53),(.079,.094,"prism",560,600,.34)]),
    "chain": (.52, [(0,.068,"shard",2040,1190,.67),(.030,.074,"shard",1610,1260,.51),(.062,.093,"spark",1690,2110,.48)]),
    "gravity": (.56, [(0,.223,"motor",195,86,.72),(.031,.193,"prism",340,176,.42),(.091,.167,"air",940,480,.34)]),
    "frost": (.49, [(0,.134,"air",1440,820,.39),(.009,.184,"glass",1318.51,988,.59),(.061,.138,"glass",1760,1490,.38)]),
    "fission": (.50, [(0,.142,"dust",1340,1770,.50),(.034,.082,"knock",431,195,.49),(.071,.119,"spark",1190,1450,.39),(.119,.076,"spark",1420,1730,.38)]),
    "turret": (.44, [(0,.077,"knock",540,255,.69),(.029,.077,"gate",790,625,.28),(.078,.085,"knock",756,411,.54)]),
    "blade": (.50, [(0,.139,"blade",1760,840,.69),(.032,.113,"shard",2760,1640,.37),(.080,.075,"knock",510,230,.30)]),
    "skill": (.66, [(0,.245,"air",530,2160,.64),(.038,.178,"motor",148,260,.46),(.140,.224,"knock",282,88,.68),(.168,.210,"prism",633,800,.36),(.191,.172,"glass",1244.51,1450,.33)]),
    "boost": (.57, [(0,.213,"prism",310,620,.56),(.036,.142,"glass",659.26,697,.48),(.121,.176,"glass",987.77,1047,.46)]),
    "upgrade": (.57, [(0,.112,"knock",286,199,.49),(.038,.132,"prism",587.33,587.33,.55),(.101,.169,"glass",880,880,.49),(.183,.205,"glass",1174.66,1174.66,.40)]),
    "reward": (.60, [(0,.072,"spark",1010,795,.41),(.040,.145,"glass",659.25,659.25,.49),(.108,.162,"glass",880,880,.49),(.190,.220,"prism",1318.51,1318.51,.45),(.205,.160,"glass",1108.73,1108.73,.21)]),
    "win": (.64, [(0,.227,"knock",261.63,130.81,.70),(0,.190,"prism",392,392,.47),(.070,.181,"glass",523.25,523.25,.44),(.147,.200,"glass",659.26,659.26,.47),(.220,.360,"prism",1046.50,1046.50,.47),(.223,.341,"glass",783.99,783.99,.30),(.246,.313,"glass",1318.51,1318.51,.20)]),
    "lose": (.52, [(0,.223,"knock",231,104,.66),(0,.176,"dust",925,398,.50),(.108,.271,"prism",370,294,.45),(.207,.321,"glass",196,185,.37)]),
    "wave": (.46, [(0,.111,"spark",603,690,.49),(.059,.158,"prism",783.99,880,.50),(.092,.179,"air",350,1060,.32)]),
    "click": (.30, [(0,.059,"knock",610,330,.69),(0,.055,"spark",920,713,.31)]),
}
SHIELD_BREAK = (.60, [
    (0,.163,"shard",2230,620,.67),(0,.208,"knock",311,110,.68),
    (.027,.176,"blade",1720,772,.43),(.048,.219,"prism",466.16,311.13,.37),
])


def smooth(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return x*x*(3-2*x)


def clip(recipe: tuple, seed: int) -> bytes:
    level, voices = recipe
    count = math.ceil((max(t+d for t,d,*_ in voices)+.009)*RATE)
    mix = [0.0] * count
    rng = random.Random(seed)
    for start, dur, tone, f0, f1, gain in voices:
        phase = low = low2 = 0.0
        onset = round(start*RATE)
        length = round(dur*RATE)
        for i in range(length):
            t = i/RATE
            k = i/max(1,length-1)
            phase += math.tau * f0 * ((f1/f0)**k) / RATE
            raw = rng.uniform(-1,1)
            low += .18*(raw-low)
            low2 += .09*(low-low2)
            noise = raw-low
            s1 = math.sin(phase)
            if tone == "knock":
                voice = .73*s1+.20*math.sin(phase*1.86)+.19*noise*math.exp(-11*k)
                decay, attack = 4.6, .006
            elif tone == "spark":
                voice = .64*s1+.24*math.sin(phase*2.07)+.085*noise
                decay, attack = 3.7, .004
            elif tone == "shard":
                voice = (.74*s1+.26*math.sin(phase*2.67))*(.73+.27*math.sin(phase*.137))+.36*noise
                decay, attack = 3.1, .004
            elif tone == "blade":
                voice = (.63*noise+.43*math.sin(phase*1.31))*(.69+.31*math.sin(phase*.19))
                decay, attack = 2.6, .014
            elif tone == "glass":
                voice = .78*s1+.16*math.sin(phase*2.018)+.072*math.sin(phase*3.92)*math.exp(-2*k)
                decay, attack = 1.6, .011
            elif tone == "prism":
                voice = .66*s1+.19*math.sin(phase*1.5)+.11*math.sin(phase*2.005)+.06*math.sin(phase*3+.2*math.sin(phase*.48))
                decay, attack = 1.65, .014
            elif tone == "gate":
                voice = (.73*s1+.19*math.sin(phase*2)+.11*math.sin(phase*3))*(.76+.24*math.sin(math.tau*22*t))
                decay, attack = 2.25, .006
            elif tone == "motor":
                voice = .65*s1+.21*math.sin(phase*2.01)+.13*math.sin(phase*2.998+.27*math.sin(phase*.30))+.29*(low-low2)
                decay, attack = 2.7, .013
            elif tone == "air":
                voice = (.61*noise+.37*(low-low2))*(.76+.24*math.sin(phase))
                decay, attack = 1.8, .026
            else:  # dust: low textured energy, not raw hiss
                voice = .80*(low-low2)+.39*noise+.26*s1
                decay, attack = 2.7, .007
            env = smooth(t/attack)*smooth((length-1-i)/max(2,round(.022*RATE)))*math.exp(-decay*k)
            mix[onset+i] += gain * env * voice

    # Remove very small DC contribution, leaving exact zero endpoints.
    dc = 2*sum(mix)/count
    for i, v in enumerate(mix):
        mix[i] = v-dc*math.sin(math.pi*i/(count-1))**2
    peak = max(abs(x) for x in mix)
    data = [round(32767*level*v/peak) for v in mix]
    with io.BytesIO() as out:
        with wave.open(out,"wb") as f:
            f.setparams((1,2,RATE,0,"NONE","PCM"))
            f.writeframes(struct.pack(f"<{count}h",*data))
        return out.getvalue()


def encode_bank(samples: dict[str, bytes]) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=9) as zipf:
        for name, sample in samples.items():
            info = zipfile.ZipInfo(name+".wav",(2026,12,19,0,0,0))
            info.create_system = 0
            info.external_attr = 0x20
            zipf.writestr(info,sample,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    return out.getvalue()


def outputs() -> dict[Path, bytes]:
    samples = {n:clip(spec,9020+i) for i,(n,spec) in enumerate(BANK.items())}
    return {
        Path("app/src/main/assets/virus/audio.zip"):encode_bank(samples),
        Path("app/src/main/assets/virus/cues/shield_break.wav"):clip(SHIELD_BREAK,9105),
    }


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("repo",type=Path)
    args.add_argument("--check",action="store_true")
    opts = args.parse_args()
    for name, contents in outputs().items():
        path=opts.repo/name
        if opts.check:
            if path.read_bytes()!=contents:
                raise SystemExit(f"Generated audio differs: {name.as_posix()}")
        else:
            path.write_bytes(contents)


if __name__=="__main__":
    main()
