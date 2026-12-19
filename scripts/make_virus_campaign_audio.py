#!/usr/bin/env python3
"""Original Virus campaign score and encounter cues. Python+NumPy+FFmpeg only."""
import argparse
import hashlib
import json
import math
import shutil
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
TAU = np.pi * 2
DEGREES = {
    "lydian": (0, 2, 4, 6, 7, 9, 11),
    "dorian": (0, 2, 3, 5, 7, 9, 10),
    "minor": (0, 2, 3, 5, 7, 8, 10),
    "phryg": (0, 1, 3, 5, 7, 8, 10),
    "major": (0, 2, 4, 5, 7, 9, 11),
    "harm": (0, 2, 3, 5, 7, 8, 11),
    "locrian": (0, 1, 3, 5, 6, 8, 10),
}
# Five sectors follow VirusOrbit.chapter; eight bosses follow VirusBoss.kind.
# bpm, beats/bar, root, scale, lead, bass, progression, motif(degree, onset, length),
# beat-group, color. Beat is a quarter-note except for grouped 6/7/5-beat cycles.
SCORES = (
    (108, 4, 50, "lydian", "glass", "felt", (0,4,1,3,0,5,4,0),
     ((0,0,.7),(2,.75,.5),(4,1.5,.9),(7,3,1)), (0,2.5), 0),
    (137, 4, 43, "phryg", "wire", "reed", (0,0,1,5,0,2,1,0),
     ((0,0,.35),(0,.5,.4),(1,1.25,.25),(-1,2.75,.4),(3,3.5,.4)), (0,1.5,2.75), 1),
    (156, 6, 48, "dorian", "mallet", "felt", (0,5,1,4,0,3,1,0),
     ((4,0,1.25),(6,2,.75),(7,3,1),(9,4.5,1.2)), (0,3), 2),
    (113, 4, 47, "major", "air", "wood", (0,3,2,5,4,3,1,0),
     ((2,0,.55),(4,.66,1.1),(3,2,.4),(5,2.66,.7),(7,3.5,.4)), (0,2), 3),
    (122, 4, 46, "minor", "keys", "reed", (0,5,2,6,0,5,3,4),
     ((0,.5,.45),(4,1.5,.7),(6,2.5,.35),(2,3.25,.65)), (0,1,2,3), 4),
    (149, 4, 42, "harm", "wire", "reed", (0,0,4,5,0,1,4,0),
     ((7,0,.3),(0,.5,.35),(4,1.5,.3),(0,2.5,.35),(6,3,.75)), (0,1.5,2.5,3.5), 1),
    (119, 5, 40, "phryg", "metal", "reed", (0,1,0,4,0,3,1,0),
     ((0,0,1.1),(4,2,.75),(1,3,1.5)), (0,2,3), 5),
    (174, 6, 45, "harm", "mallet", "wire", (0,2,4,1,0,6,4,0),
     ((-1,0,.6),(0,1,.6),(1,3,.6),(5,4,.65),(4,5,.75)), (0,1.5,3,4.5), 6),
    (136, 7, 42, "locrian", "metal", "wood", (0,1,0,4,0,2,3,0),
     ((0,0,.8),(4,2.5,.4),(5,3.5,.3),(4,4,.5),(1,5.75,.75)), (0,2,4,5.5), 5),
    (168, 6, 46, "phryg", "air", "felt", (0,1,2,4,0,5,1,0),
     ((5,0,1.25),(4,1.5,1),(3,3,1.25),(0,4.5,1.2)), (0,3), 2),
    (105, 4, 38, "minor", "glass", "wood", (0,2,5,4,0,6,3,0),
     ((0,0,1.8),(2,2,.55),(-1,2.75,1.15)), (0,2.75), 3),
    (115, 4, 53, "dorian", "keys", "felt", (0,1,3,4,0,5,4,0),
     ((0,0,.3),(3,.5,.35),(5,1,.95),(6,2.5,.45),(7,3,1)), (0,1.5,2.5), 0),
    (143, 4, 44, "harm", "mallet", "wire", (0,6,5,4,0,1,5,0),
     ((7,0,.2),(4,.75,.3),(2,1.5,.5),(2,2.25,.4),(4,2.75,.4),(7,3.5,.45)), (0,1.75,2.5), 4),
)
TITLES = (
    "Signals at Dawn", "Ember Relay", "Blue-Glass Current", "Green Laboratory", "Electric Bloom",
    "Rusher / Vector Lock", "Iron Wall / Foundry Gate", "Hive / Six Wings", "Fission / Broken Meter",
    "Plague Ring / Orbit Warning", "Gravity Core / Downwell", "Regenerator / Return Signal",
    "Mirror Lord / Opposed Echoes",
)
SFX = (
    ("launch", 0.53, (62, 69, 74), "glass", .53),
    ("boss_01_arrive", 0.50, (48, 52, 60), "wire", .58),
    ("boss_02_arrive", 0.60, (41, 47, 42), "metal", .61),
    ("boss_03_arrive", 0.52, (62, 65, 73), "mallet", .56),
    ("boss_04_arrive", 0.46, (45, 54, 51), "wire", .56),
    ("boss_05_arrive", 0.66, (70, 65, 58), "air", .58),
    ("boss_06_arrive", 0.67, (51, 46, 39), "metal", .60),
    ("boss_07_arrive", 0.55, (53, 58, 65), "keys", .55),
    ("boss_08_arrive", 0.58, (60, 67, 59, 71), "glass", .56),
    ("chain_reward", 0.64, (60, 65, 72, 81), "keys", .56),
)
WINDOWS_CREATION_FLAGS = 0


def command(args, **kw):
    return subprocess.run(args, check=True, creationflags=WINDOWS_CREATION_FLAGS, **kw)


def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


def degree(root, scale, step):
    return root + scale[step % len(scale)] + 12 * (step // len(scale))


def time(n):
    return np.arange(n, dtype=np.float64) / SR


def shape(t, attack, decay, release):
    length = t[-1] + 1 / SR
    return np.minimum(1, t / attack) * np.exp(-t / decay) * np.minimum(1, (length - t) / release)


def voice(kind, f, duration):
    t = time(max(2, round(SR * duration)))
    p = TAU * f * t
    s = np.sin
    if kind == "glass":
        a = s(p + .52 * s(2 * p) * np.exp(-t * 6)) + .27*s(2.005*p)*np.exp(-t*8)+.12*s(3.008*p)*np.exp(-t*18)
        env = shape(t, .008, .62, .065)
    elif kind == "felt":
        a = .84*s(p)+.31*s(2*p)*np.exp(-t*9)+.16*s(3.003*p)*np.exp(-t*19)
        env = shape(t, .009, .46, .06)
    elif kind == "wire":
        a = sum((1/i)**.78*s(i*p+.19*s(TAU*2*t)) for i in range(1, 7))*.57
        env = shape(t, .014, .47, .08)
    elif kind == "reed":
        a = .82*s(p)+.31*s(2*p)+.12*s(3*p)+.13*s(p*.5)
        env = shape(t, .011, .40, .045)
    elif kind == "mallet":
        a = s(p+.31*s(2.002*p)*np.exp(-t*13))+.19*s(p*3.43)*np.exp(-t*25)
        env = shape(t, .004, .35, .065)
    elif kind == "air":
        a = s(p+.22*s(TAU*4.2*t))*.83+.22*s(2.003*p)+.13*s(3.007*p)
        env = shape(t, .062, 1.8, .14)
    elif kind == "wood":
        a = .92*s(p)+.22*s(3*p)*np.exp(-t*8)+.16*s(5*p)*np.exp(-t*18)
        env = shape(t, .007, .42, .035)
    elif kind == "metal":
        a = s(p+.66*s(2.7*p)*np.exp(-t*8))+.29*s(p*3.021)*np.exp(-t*12)+.19*s(4.709*p)*np.exp(-t*19)
        env = shape(t, .007, .49, .08)
    elif kind == "keys":
        a = s(p)+.28*s(2.002*p)+.16*s(3.98*p)*np.exp(-t*9)+.09*s(5.001*p)*np.exp(-t*24)
        env = shape(t, .019, 1.15, .12)
    elif kind == "pad":
        a = .5*s(p)+.28*s(p*1.004)+.27*s(p*.997)+.14*s(2*p+.26*s(TAU*1.1*t))
        env = shape(t, .18, 3.8, .38)
    else:
        raise ValueError(kind)
    return (a * env).astype(np.float32)


def drum(name, color, index):
    rng = np.random.default_rng(color*10091 + index*211 + len(name)*197)
    s = np.sin
    if name == "kick":
        t = time(round(SR * (.28 if color in (1, 4, 5) else .23)))
        f = (54, 66, 51, 58, 64, 50, 57)[color]
        pitch = TAU * (f * t + (88 + 3*color)*.027*(1-np.exp(-t/.027)))
        return ((s(pitch) + .09*s(pitch*1.99)) * shape(t, .002, .085, .06)).astype(np.float32)
    if name == "snare":
        t = time(round(SR * (.21 + (color % 3)*.035)))
        noise = rng.normal(0, .35, len(t))
        high = noise - np.r_[0, noise[:-1]] * .67
        ring = s(TAU*(164 + 19*color)*t) + .35*s(TAU*(271 + 16*color)*t)
        clap = (.4 + .31*np.exp(-((t-.012)/.005)**2)+.32*np.exp(-((t-.024)/.007)**2))
        return ((ring*.43*np.exp(-t/.042) + high*.68*clap) * shape(t, .003, .088, .02)).astype(np.float32)
    n = round(SR * (.08 if name == "hat" else .28))
    t = time(n)
    white = rng.normal(0, .33, n)
    grit = white - np.r_[0, white[:-1]]
    choke = .025 if name == "hat" else .120
    return ((grit*.65 + .18*s(TAU*(4300+97*color)*t)) * shape(t,.004, choke,.027)).astype(np.float32)


class Mix:
    def __init__(self, secs):
        self.x = np.zeros((round(secs * SR), 2), np.float32)

    def put(self, sig, start, gain, pan=0, room=0):
        self.direct(sig, start, gain, pan)
        if room:
            self.direct(sig, start+.081, gain*room, -.56*pan)
            self.direct(sig, start+.153, gain*room*.46, .74 if pan < 0 else -.74)

    def direct(self, sig, start, gain, pan):
        i = round(start * SR)
        stop = min(i+len(sig), len(self.x))
        if stop <= i or i < 0:
            return
        ang = (pan + 1) * np.pi/4
        self.x[i:stop,0] += sig[:stop-i] * (gain * np.cos(ang))
        self.x[i:stop,1] += sig[:stop-i] * (gain * np.sin(ang))


def song(n, bars=44):
    bpm, bpb, root, mode, lead, bass, progression, motif, groups, color = SCORES[n]
    beat = 60 / bpm
    mix = Mix(bars*bpb*beat)
    scale = DEGREES[mode]
    kit = {(k,i): drum(k,color,i) for i in range(4) for k in ("kick","snare","hat","open")}
    for bar in range(bars):
        start = bar*bpb*beat
        section = min(5, bar // 8)
        phase = bar % 8
        boss = n >= 5
        chord = progression[bar % len(progression)]
        if section == 2 and phase > 1:
            chord = progression[(bar+2) % len(progression)]
        mirror = n == 12 and bool(bar & 1)
        if bar >= bars - 2:
            chord = progression[0]
        if bar < bars-1:
            for j, off in enumerate((0,2,4,6)):
                if off == 6 and color in (1, 5):
                    continue
                note = degree(root+12, scale, chord+off)
                mix.put(voice("pad",midi(note),beat*(bpb+.5)),start+.026*j,
                    (.073 if section in (1,3,4) else .10)*(1.12 if j==0 else .86),(-.58,-.2,.26,.56)[j],.21)
        accent = (1.0 if section in (1, 3, 4) else .8) * (1 if bar < bars-1 else .75)
        for j,g in enumerate(groups):
            when = start + g*beat
            k = chord + (4 if j==len(groups)-1 and phase%2 else 0)
            if bar < bars-1 or j == 0:
                mix.put(voice(bass,midi(degree(root-12,scale,k)),beat*
                    (.68 if color in (1,4,5) else 1.1)),when,.22*accent,0)
                if (section!=2 or j==0) and (bar or j==0 or boss):
                    mix.put(kit["kick",j % 4],when,.22*accent)
        if bar < bars-1 and (bar or boss):
            for j in range(bpb * 2):
                at = j/2
                if color==3:
                    at += .115 if j&1 else 0
                if (j % (3 if color == 6 else 2) or section in (1, 3, 4)) and not (section==2 and j%2==0):
                    mix.put(kit["hat",j%4],start+at*beat,(.037 if j%2 else .025)*accent, -.44 if j&1 else .36)
            for j,sn in enumerate({0:(2,),1:(1,3),2:(3,),3:(1.115,3.115),4:(1,3),5:(2,4),6:(3,5.5)}[color]):
                if sn < bpb and section!=2:
                    mix.put(kit["snare",(bar+j)%4],start+sn*beat,.20*accent, -.13 if j&1 else .12, .17)
        if phase in (0,1,3,4,5,7) or section in (1,4):
            choices = motif[:-1] if bar==bars-1 else motif
            for j,(step, on, leng) in enumerate(choices):
                if on >= bpb or (bar==bars-1 and on >= bpb-1):
                    continue
                run = step + (chord if phase in (2,3,5,7) else 0)
                if phase in (4,5):
                    run = (step + 4) if j%2 else (step + 2)
                if mirror:
                    run = 7-run
                high = root+12+(12 if phase==7 and (color in (0,2,4,6)) else 0)
                pitch = midi(degree(high,scale,run))
                p = (0,.20,-.26,.36,-.40)[j%5] * (-1 if mirror else 1)
                mix.put(voice(lead,pitch,beat*min(leng,bpb-on)),start+on*beat,
                        (.15 if section == 2 else .135) * (1 if j == 0 else .93), p, .34)
                if (section in (3,4) and j%2==0 and on+.50 < bpb-0.1 and bar < bars-1):
                    upper = degree(root+24,scale,run+2)
                    mix.put(voice("glass" if color<4 else "keys",midi(upper),beat*min(.65,bpb-on-.48)),
                            start+(on+.48)*beat,.069,-.62 if p>=0 else .62,.33)
        if phase in (3,7) and bar<bars-1 and section in (1,3,4):
            mix.put(kit["open",2],start+(bpb-.48)*beat,.068,.62,.20)
    # Small endpoint fades prevent a click when Android loops the Ogg. Harmonic last bar
    # returns to the tonic at the first bar, with no loud impact tail crossing the seam.
    x = mix.x
    x[:round(SR*.033)]*=np.linspace(0,1,round(SR*.033),dtype=np.float32)[:, None]
    x[-round(SR*.160):]*=np.linspace(1,0,round(SR*.160),dtype=np.float32)[:, None]
    x = np.tanh(x*1.45)
    return x * (.73/max(.01,float(np.abs(x).max())))


def cue(n):
    name,length,notes,timbre,peak = SFX[n]
    mx = Mix(length)
    for i,note in enumerate(notes):
        at = .016 + i*length/(len(notes)+1.15)
        mx.put(voice(timbre,midi(note),min(.37,length-at)),at,.70 if i==0 else .55,(-.30,.26,-.32,.34)[i],.10)
    if name.startswith("boss"):
        f = 75 + n*4
        t = time(round(SR*min(.29,length)))
        a = np.sin(TAU*(f*t+82*.030*(1-np.exp(-t/.030))))*shape(t,.008,.077,.038)
        mx.put(a.astype(np.float32),0,.38)
    if name == "chain_reward":
        mx.put(voice("glass",midi(79),.20),.35,.17,.42,.18)
    peak_fade = round(SR*.02)
    mx.x[-peak_fade:] *= np.linspace(1,0,peak_fade,dtype=np.float32)[:,None]
    return mx.x*(peak/max(.01,float(np.abs(mx.x).max())))


def save_pcm(path,x):
    with wave.open(str(path),"wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x*32767).astype("<i2").tobytes())


def summary(path, title, x):
    return dict(file=path.name,title=title,seconds=round(len(x)/SR,3), bytes=path.stat().st_size,
                sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                peak_dbfs=round(20*math.log10(float(np.abs(x).max())),2),
                rms_dbfs=round(20*math.log10(float(np.sqrt(np.mean(np.square(x))))),2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--ffmpeg",default="ffmpeg")
    ns = parser.parse_args()
    ffmpeg=shutil.which(ns.ffmpeg)
    if not ffmpeg:
        raise SystemExit("FFmpeg with libvorbis is required")
    out=ns.out.resolve()
    out.mkdir(parents=True,exist_ok=True)
    scores=[]; cues=[]
    with tempfile.TemporaryDirectory(prefix="virus-score-") as tmp:
        pcm=Path(tmp)/"source.wav"
        for i,title in enumerate(TITLES):
            # Early sectors source tracks stay long enough to develop without stretching/repetition.
            x=song(i,48 if i<5 else 44)
            path=out/("sector_%02d.ogg"%(i+1) if i<5 else "boss_%02d.ogg"%(i-4))
            save_pcm(pcm,x)
            command([ffmpeg,"-y","-v","error","-nostdin","-i",str(pcm),"-c:a","libvorbis","-q:a","5",
                    "-map_metadata","-1","-metadata","title="+title,str(path)])
            scores.append(summary(path,title,x))
            print(path.name,scores[-1]["seconds"],scores[-1]["bytes"],flush=True)
        for i,(name,*_) in enumerate(SFX):
            x=cue(i); path=out/(name+".wav")
            save_pcm(path,x)
            cues.append(summary(path,name,x))
        (out/"audio_manifest.json").write_text(json.dumps(dict(
            source="Original authored synthesizer score and cues; no source recordings or samples.", scores=scores,cues=cues),
            indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print("Audio bytes:",sum(row["bytes"] for row in scores+cues),flush=True)


if __name__=="__main__":
    main()
