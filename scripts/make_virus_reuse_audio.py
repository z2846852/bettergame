#!/usr/bin/env python3
"""Original procedural score and foley for the recurring Virus battle catalog.
Needs NumPy and FFmpeg with libvorbis. No sampled/downloaded content or file padding.
Program and manifests are source of truth; asset identifiers are runtime-stable.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import math
from pathlib import Path
import subprocess
import wave

import numpy as np

ROOT = Path(__file__).resolve().parents[1] / "app/src/main/assets/virus/reuse/audio"
SR = 44100
TAU = np.float32(math.tau)
FAMILIES = (
    "shot", "hit", "pop", "split", "crit", "shield", "dodge", "break",
    "wave", "reward", "spread", "missile", "laser", "chain", "gravity",
    "frost", "fission", "turret", "blade",
)
# BPM, beats, root MIDI, idiomatic harmony, tuneful register.
PALETTES = [
    (124, 4, 45, (0, 3, 5, 7, 10), (0, 8, 3, 10), "Orbital", "FM brass / square bass"),
    (148, 4, 42, (0, 2, 4, 7, 9), (0, 5, 2, 7), "Solar", "bright syncopated plucks / breakbeat"),
    (164, 6, 48, (0, 2, 3, 7, 9), (0, 10, 5, 8), "Crystal", "six-beat glass bells / tuned drums"),
    (121, 4, 47, (0, 2, 3, 7, 10), (0, 3, 8, 5), "Growth", "wooden mallets / rolling bass"),
    (139, 4, 44, (0, 1, 3, 7, 8), (0, 6, 3, 1), "Reactor", "industrial polysynth / half-time accents"),
]
BOSS_HARMONY = [
    (0, 3, 6, 7, 10), (0, 1, 4, 7, 8), (0, 2, 6, 7, 11), (0, 2, 3, 5, 9),
    (0, 1, 5, 6, 11), (0, 3, 5, 8, 10), (0, 2, 4, 6, 9), (0, 1, 3, 6, 10),
]
BOSS_CONTOURS = [(0, 1, 2, 0), (0, 4, 1, 3), (0, 2, 3, 4), (0, 3, 2, 1),
                 (2, 0, 1, 4), (1, 3, 0, 4), (4, 2, 0, 1), (0, 1, 4, 2)]


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def time(seconds):
    return np.arange(max(3, round(seconds * SR)), dtype=np.float32) / SR


def oscillator(p):
    return np.sin(TAU * p)


def edge(t, attack=.006, release=.05):
    return np.minimum(1, t / attack) * np.minimum(1, (t[-1] - t) / release)


def synth(note, length, patch, color):
    t = time(length)
    phase = t * hz(note)
    bend = phase + .10 * oscillator(t * (4.1 + color * .3))
    if patch == "bass":
        # Keep a bright second harmonic so the attack isn't lost on phone speakers.
        y = oscillator(phase) + .36 * oscillator(phase * 2) + .18 * oscillator(phase * 3)
        y += (.15 + color * .034) * np.exp(-t * 6) * oscillator(phase * 5 + .31)
        env = edge(t, .008, .038) * (.28 + .72 * np.exp(-t * (2.3 + .3 * color)))
    elif patch == "pad":
        y = oscillator(phase) + .35 * oscillator(phase * 1.004) + .27 * oscillator(phase * 1.998)
        y += .12 * oscillator(phase * 3.005 + .13 * oscillator(t * .46))
        env = edge(t, .19, .23) * (.76 + .24 * oscillator(t * .35 + .25))
    elif patch == "lead":
        y = .78 * oscillator(bend + .30 * np.exp(-t * 2.4) * oscillator(bend * (1.5 + color * .36)))
        y += .21 * oscillator(bend * 2.002) + .11 * oscillator(bend * 4.002 + .23)
        env = edge(t, .018, .065) * (.58 + .42 * np.exp(-t * 3.9))
    else:
        if color == 2:  # glass; the longest partial decays at the fundamental
            y = oscillator(phase) + .27 * oscillator(phase * 2.76) * np.exp(-t * 7)
            y += .42 * oscillator(phase * 1.99) * np.exp(-t * 4)
        elif color == 3:  # wood mallet, odd upper partials fall away quickly
            y = oscillator(phase) + .32 * oscillator(phase * 3.01) * np.exp(-t * 12)
            y += .20 * oscillator(phase * 4.96) * np.exp(-t * 19)
        else:
            y = oscillator(phase + (.24 + color * .08) * np.exp(-t * 7) * oscillator(phase * 3))
            y += .22 * oscillator(phase * 1.003)
        env = edge(t, .003, .075) * np.exp(-t * (5.0 + color * .74))
    return np.float32(y * env)


def drum(name, color, size, rng):
    length = {"kick": .24, "snare": .19, "clack": .135, "hat": .070,
              "open": .20, "tom": .225, "crash": .45}[name]
    t = time(length)
    noise = rng.normal(0, 1, len(t)).astype(np.float32)
    hp = noise - np.r_[np.float32(0), noise[:-1]] * .72
    if name == "kick":
        phase = (53 + color * 4 + size * .5) * t + (83 + color * 3) * .026 * (1-np.exp(-t/.026))
        y = (oscillator(phase) + .25 * oscillator(2 * phase)) * np.exp(-t * 14)
        y += .056 * hp * np.exp(-t * 105)
    elif name in ("snare", "clack"):
        body = oscillator(t * (160 + color * 16)) * np.exp(-t * 37)
        y = (.33 * body + .25 * hp) * np.exp(-t * (20 + 2 * size))
        if name == "clack":
            y = (.37 * hp + .63 * oscillator(t * (219 + color * 24)) * oscillator(t * 916)) * np.exp(-t * 39)
    elif name == "tom":
        y = oscillator(t * (130 + color * 25) + .36 * (1-np.exp(-t/.018))) * np.exp(-t*16)
        y += .09 * hp * np.exp(-t*28)
    else:
        y = (.46 * hp + .29 * oscillator(t*(3140 + 130 * color)) * oscillator(t*2331))
        y *= np.exp(-t * {"hat": 49, "open": 22, "crash": 10}[name])
    return np.float32(y * edge(t, .0015, .012))


def add_canvas(mix, at, sig, strength, pan=0):
    # Circular mix includes natural reverb tails from the previous musical phrase;
    # all timings share the bar clock rather than accumulating fractional offsets.
    at %= len(mix)
    a = min(len(mix)-at, len(sig))
    spatial = np.sqrt(np.array([1-pan,1+pan], dtype=np.float32) * .5) * strength
    mix[at:at+a] += sig[:a,None] * spatial
    if a<len(sig):
        mix[:len(sig)-a] += sig[a:,None] * spatial


def score(chapter, variation, elite=None):
    rng = np.random.default_rng(83290 + 351 * chapter + 45 * variation + (elite+1 if elite is not None else 0)*117)
    bpm, beats, root, scale, progression, region, flavor = PALETTES[chapter]
    if elite is not None:
        bpm = (148, 126, 158, 132, 145, 137, 151, 129)[elite]
        beats = (4,4,4,4,4,6,4,4)[elite]
        root = (40,44,43,41,46,45,47,38)[elite]
        scale = BOSS_HARMONY[elite]
        progression = tuple(scale[n] for n in BOSS_CONTOURS[elite])
        region = f"Boss {elite+1}"
    else:
        bpm += (0, +7, -8)[variation]
    bars = 48
    beat = 60 / bpm
    mix = np.zeros((round(bars*beats*beat*SR),2), dtype=np.float32)
    render_cache = {}
    kit = {k:[drum(k,chapter,i,rng) for i in range(3)] for k in ("kick","snare","clack","hat","open","tom","crash")}
    melody_shapes = ((0,1,2,1,3,2,4,2), (0,2,1,4,2,3,1,3), (0,3,4,2,1,0,3,2))
    seq = melody_shapes[variation]
    if elite is not None:
        seq = BOSS_CONTOURS[elite] * 2

    def place(bar, pos, signal, strength, pan=0):
        add_canvas(mix, round((bar*beats+pos)*beat*SR), signal, strength, pan)

    def note(bar, pos, midi, duration, patch, strength, pan=0, ghost=False):
        sec = duration*beat
        key = (midi, round(sec, 5), patch)
        if key not in render_cache:
            render_cache[key] = synth(midi, sec, patch, chapter)
        sound = render_cache[key]
        place(bar,pos,sound,strength,pan)
        if ghost:
            place(bar,pos+.46,sound,strength*.19,-pan*.73)
            place(bar,pos+.91,sound,strength*.09,pan*.43)

    for bar in range(bars):
        part = bar // 8
        fill = bar % 8 == 7
        root_note = root + progression[(bar//2 + (part==2) + (part==4)*2) % 4]
        if part==3 and bar%8 in (2,3,6,7):
            root_note += scale[1]
        light = (bar % 8 < 4 and part in (2,4))
        heat = (part in (1,3,5) or elite is not None)
        bass_positions = (
            (0,.75,1.5,2.5,3.25) if beats==4 else (0,1,2.5,3.5,5),
            (0,.5,1.75,2,3.5) if beats==4 else (0,.75,1.75,3,4.75),
            (0,1.25,2.0,2.75,3.5) if beats==4 else (0,1.5,2.25,3,4.5,5.25),
        )[variation]
        if light:
            bass_positions = (0, 2 if beats==4 else 3.5)
        for k,pos in enumerate(bass_positions):
            midi = root_note + (12 if k%4==3 else 0) + (scale[3] if k%6==4 else 0) - 7
            note(bar,pos,midi,.54 if not light else 1.12,"bass",.136*(1 if k==0 else .78))
        chord_mode = (0, 3 if chapter in (0,2,4) else 4, 7, scale[-1] if part in (1,3) else 12)
        for j,delta in enumerate(chord_mode):
            note(bar,0,root_note + 12 + delta,beats*.99,"pad",.041 if light else .027,(j-1.5)*.24)
        for off in ((0,1.0,2.5) if variation==1 else (0,1.75,2.75)) if beats==4 else (0,2.5,3.5,5):
            if not light or off==0:
                place(bar,off,kit["kick"][(bar+int(off))%3],.24 if off==0 else .17)
        if not light:
            for off in ((1,3) if variation!=2 else (1.5,3)) if beats==4 else (1.5,4.5):
                name="clack" if chapter==3 or (chapter==2 and part%2==0) else "snare"
                place(bar,off,kit[name][bar%3],.115 if heat else .088,.04)
        for i in range(beats*2):
            if (i%2==1 or heat) and (not light or i%4==3):
                off=i/2 + (.055 if i%2 else 0)
                name="open" if i%8==7 and (fill or heat) else "hat"
                place(bar,off,kit[name][(bar+i)%3],.023+float(rng.uniform(0,.019)),(-1)**i*.39)
        if fill:
            for i,off in enumerate((beats-1.5,beats-1,beats-.5)):
                place(bar,off,kit["tom"][i],.10+.014*i,(i-1)*.36)
        if (bar%16)==8:
            place(bar,0,kit["crash"][bar%3],.101,.15)
        notes = ((.0,.75,1.5,1.75,2.5,3.25) if beats==4 else (0,.5,1.5,2.25,3,4.5,5.5))
        if light:
            notes = (.5,2.25,3.5) if beats==4 else (.5,2,4,5.25)
        if variation==1 and bar%2==0:
            notes = tuple(p+.20 for p in notes if p+.2<beats)
        for i,off in enumerate(notes):
            degree = seq[(i+(bar%4)*2+part)%len(seq)]
            root_mel = root_note + (12 if i % 3 == 2 else 24)
            note(bar,off,root_mel+scale[degree],.64 if i%2==0 else .38,"pluck",.059 if not heat else .067,(-1)**i*.43,True)
        if heat and (bar%4 in (0,1,3) or variation==2):
            step = 2 if variation==0 else 3
            phrase = ((0, .95, int(seq[bar%8])), (1, 1.12, int(seq[(bar+step)%8])),
                      (2.5, 1.32 if beats==4 else 2.2, int(seq[(bar+1)%8])))
            for off,dur,d in phrase:
                note(bar,off,root_note+12+scale[d],dur,"lead",.076 if elite is None else .10,.17,True)
    # Symmetric damping protects resampling and phone output while retaining the
    # few dB of music headroom used by audio duck before important announcements.
    target=.118 if elite is None else .129
    mix *= target / max(.001,float(np.sqrt(np.mean(mix*mix))))
    mix = np.float32(np.tanh(mix * 1.18) / 1.18)
    edge_frames = round(.009 * SR)
    ramp = np.sin(np.linspace(0,math.pi/2,edge_frames,dtype=np.float32))**2
    mix[:edge_frames] *= ramp[:,None]
    mix[-edge_frames:] *= ramp[::-1,None]
    return mix,(bpm,beats,bars,region,flavor)


def sweep(t, start, end):
    return start*t+(end-start)*t*t/(2*max(float(t[-1]),.001))


def cue(name, take):
    lookup={"shot":.122,"hit":.156,"pop":.258,"split":.239,"crit":.316,"shield":.339,
            "dodge":.435,"break":.44,"wave":.437,"reward":.48,"spread":.224,
            "missile":.29,"laser":.32,"chain":.365,"gravity":.41,"frost":.34,
            "fission":.334,"turret":.263,"blade":.271}
    seed=16951+FAMILIES.index(name)*236+take*17
    rng=np.random.default_rng(seed)
    t = time(lookup[name]+take*.013)
    noise=rng.normal(0,.32,len(t)).astype(np.float32)
    edge_noise=noise-np.r_[np.float32(0),noise[:-1]]*.84
    sm=np.cumsum(noise,dtype=np.float32)
    sm=sm-np.interp(t,(0,t[-1]),(sm[0],sm[-1])).astype(np.float32)
    if name=="shot":
        # Three actual pulses: dry coil / chirped relay / doubled flanked packet.
        y = .67*oscillator(sweep(t,(792,1120,960)[take],(390,480,590)[take]))*np.exp(-t*(34-take*6))
        y += .27*edge_noise*np.exp(-t*52)
        if take==2: y += .39*np.roll(y,round(SR*.027))*np.minimum(1,t/.028)
    elif name=="hit":
        y = .55*oscillator(sweep(t,352+take*98,99+take*24))*np.exp(-t*22)
        y += .53*edge_noise*np.exp(-t*(33+take*4))
    elif name in ("pop","split","fission"):
        y=np.zeros_like(t)
        count = {"pop":2,"split":3,"fission":4}[name]
        for j in range(count):
            u=np.maximum(0,t-(.021+j*.031+take*.007))
            y += (.49*oscillator(sweep(u,343+j*177+take*64,134+j*84))+.29*edge_noise)*np.exp(-u*(22+j*4))*np.minimum(1,u/.005)/(1+j*.29)
    elif name in ("crit","shield","wave","reward","dodge"):
        melodic={
            "crit":(65,72,81), "shield":(57,62,69), "wave":(59,64,69),
            "reward":(62,66,69,74), "dodge":(74,70,78),
        }[name]
        y=np.zeros_like(t)
        spacing={"dodge":.108,"reward":.087,"wave":.094,"shield":.072,"crit":.070}[name]
        color = (0,2,5)[take] if name != "dodge" else (0,1,-1)[take]
        for i,key in enumerate(melodic):
            d=t-i*(spacing+.005*take)
            u=np.maximum(d,0)
            f=hz(key+color + ((take==2) and (i%2==1) and name!="dodge"))
            body=oscillator(u*f + (.34 if name in ("shield","dodge") else .23)*oscillator(u*f*1.98))
            y += .52 * body * np.minimum(1,u/.009) * np.exp(-u*(11+i))
        if name=="dodge":
            y += .09*edge_noise*np.exp(-t*9)*(.5+.5*oscillator(t*18))
    elif name=="break":
        y=.56*oscillator(sweep(t,690+take*147,123))*np.exp(-t*6.9)
        for j in range(4+take):
            u=np.maximum(0,t-(.018+j*.038))
            y+=(.22*edge_noise + .14*oscillator(u*(1580+j*331)))*np.minimum(1,u/.003)*np.exp(-u*(18+4*j))
    elif name in ("spread","turret"):
        y=np.zeros_like(t)
        for j in range((2 if name=="spread" else 3)+take):
            u=np.maximum(0,t-.021-j*(.032-.004*take))
            y+=.55*(oscillator(sweep(u,560+95*j,245+31*take))+.49*edge_noise)*np.minimum(1,u/.003)*np.exp(-u*21)/(1+j*.22)
    elif name in ("missile","gravity"):
        p=sweep(t,189 if name=="missile" else 376,486+take*109 if name=="missile" else 57+take*19)
        y=(.56*oscillator(p+.29*oscillator(p*.41))+.123*oscillator(3*p))*np.exp(-t*2.7)
        y+=edge_noise*(.27 if name=="missile" else .13)*np.exp(-t*7)
        y*=1-.20*oscillator(t*(11+take*4))
    elif name=="laser":
        p=sweep(t,1156+take*139,780+take*86)
        y=(.65*oscillator(p+.31*oscillator(t*39))+.18*oscillator(p*.497))*np.exp(-t*4.8)
        y*=.82+.18*oscillator(t*(15+take*12))
    elif name=="chain":
        y=(.44*edge_noise+.45*oscillator(sweep(t,404+take*160,842+take*196)))*np.exp(-t*5.2)
        y*= np.abs(oscillator(t*(15+take*4)+.14))**2
    elif name=="frost":
        y=.26*edge_noise*np.exp(-t*7)
        for i,f in enumerate((670,1120,1580,2170)):
            u=np.maximum(0,t-i*(.025+take*.009))
            y+=.25*oscillator(u*f*(1+.082*take))*np.minimum(1,u/.008)*np.exp(-u*(11+i*3))
    else: # blade
        y=(.49*edge_noise+.54*oscillator(sweep(t,253+92*take,2090+240*take)))*np.exp(-t*6.1)
        y*=np.sin(np.minimum(1,t/(.069+take*.011))*math.pi*.5)
    y = np.float32(y * edge(t, .008 if name in ("gravity","shield") else .0035, .060))
    # Deterministic peak and dynamic range, no clipped WAV at full gain.
    ceiling = .49 if name in ("dodge","break","reward","shield") else .43
    y *= ceiling / max(.001, float(np.max(np.abs(y))))
    return y


def pcm(data):
    return np.round(np.clip(data,-1,1)*32767).astype("<i2").tobytes()


def describe(path,data,details):
    return {"file":path.name,"seconds":round(len(data)/SR,5),
            "bytes":path.stat().st_size,"source":"original procedural composition",
            "sha256":hashlib.sha256(path.read_bytes()).hexdigest(),
            "peak":round(float(np.max(np.abs(data))),5),
            "rms":round(float(np.sqrt(np.mean(np.square(data)))),5), **details}


def render_score(out, ffmpeg, quality, chapter, variation, elite):
    filename=f"boss_{elite+1:02}.ogg" if elite is not None else f"sector_{chapter+1:02}_{chr(97+variation)}.ogg"
    file = out / filename
    data, (bpm,meter,bars,region,palette) = score(chapter,variation,elite)
    subprocess.run([ffmpeg,"-v","error","-nostdin","-y","-f","s16le","-ar",str(SR),"-ac","2","-i","pipe:0","-c:a","libvorbis",
                    "-q:a",str(quality),"-map_metadata","-1",str(file)],input=pcm(data),check=True)
    stats=describe(file,data,{"arrangement":region,"tempo":bpm,"meter_beats":meter,"bars":bars,"instrumentation":palette})
    print(f"{filename} {stats['seconds']:.1f}s {stats['bytes']} B",flush=True)
    return stats


def render_bank(out):
    rows=[]
    for family in FAMILIES:
        for i in range(3):
            y=cue(family,i)
            p=out/f"{family}_{i+1}.wav"
            with wave.open(str(p),"wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(SR)
                w.writeframes(pcm(y))
            rows.append(describe(p,y,{"use":family,"alternate":i+1}))
    return rows


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path,default=ROOT)
    parser.add_argument("--ffmpeg",default="ffmpeg")
    parser.add_argument("--quality",type=float,default=3.0)
    parser.add_argument("--workers",type=int,default=3)
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    cues=render_bank(args.out)
    jobs=[(c,v,None) for c in range(5) for v in range(3)]
    jobs += [(b%5,(b+2)%3,b) for b in range(8)]
    with ThreadPoolExecutor(max_workers=args.workers) as executor:
        tracks=list(executor.map(lambda j:render_score(args.out,args.ffmpeg,args.quality,*j),jobs))
    (args.out/"manifest.json").write_text(json.dumps({"format":1,"scores":tracks,"cues":cues},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f"Bundled reusable audio: {len(tracks)} tracks, {len(cues)} cues, {sum(x['bytes'] for x in tracks+cues)} bytes")


if __name__=="__main__":
    main()

