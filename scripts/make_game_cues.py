#!/usr/bin/env python3
"""Deterministic, offline procedural sound bank for Better Game.

All source synthesis is oscillators and seed noise; no samples from elsewhere.
Run with a repository-relative staging root. Nothing from a live checkout is
read or written. Native assets are actual PCM WAV; Pulse embeds PCM literals
to work in the offline Android WebView without fetch/file access or CORS.
"""
from __future__ import annotations

import argparse
import base64
import io
import math
import random
import struct
import wave
from pathlib import Path

TAU = math.tau
SR = 22050

# Each voice: onset seconds, length, waveform, initial Hz, final Hz, level.
# Timbre and timing (not volume alone) distinguish warnings from payoff.
NATIVE = {
    "route_checkpoint": [(0,.085,"wood",580,510,.4),(.039,.116,"bell",680,689,.23)],
    "counter": [(0,.105,"wood",385,211,.52),(.023,.109,"wind",470,740,.21),(.071,.185,"bell",740,815,.31)],
    "route_ready": [
        (0, .11, "pulse", 640, 530, .51), (.118, .15, "pulse", 565, 485, .35),
        (.002, .21, "wind", 350, 170, .18)],
    "route_ready_alt": [
        (0, .115, "pulse", 745, 550, .48), (.125, .15, "pulse", 620, 520, .35),
        (.002, .22, "wind", 385, 178, .19)],
    "route_success": [
        (0, .095, "glass", 392, 392, .38), (.070, .15, "glass", 587.33, 587.33, .32),
        (.145, .25, "glass", 783.99, 783.99, .40),
        (.145, .23, "bell", 523.25, 523.25, .24)],
    "route_success_alt": [
        (0, .098, "glass", 440, 440, .38), (.069, .145, "glass", 659.26, 659.26, .32),
        (.142, .245, "glass", 880, 880, .41), (.142, .23, "bell", 587.33, 587.33, .23)],
    "route_missed": [
        (0, .12, "wood", 280, 198, .46), (.118, .16, "wood", 203, 151, .43),
        (.005, .12, "wind", 245, 145, .17)],
    "route_missed_alt": [
        (0, .12, "wood", 252, 181, .43), (.118, .153, "wood", 190, 117, .39),
        (.006, .124, "wind", 250, 135, .18)],
}
WEB = {
    "click": [(0, .061, "wood", 520, 307, .5)],
    "preview": [(0, .13, "glass", 540, 635, .43), (.061, .16, "bell", 788, 788, .25)],
    "lift": [(0, .097, "bell", 392, 405, .42), (.075, .18, "glass", 590, 605, .33)],
    "enter": [(0, .132, "wood", 314, 224, .44), (.041,.19,"wind",340,625,.24),(.103,.21,"bell",523,523,.35)],
    "down": [(0, .115, "wood", 260, 177, .4), (.092, .15, "bell", 217, 180, .3)],
    "fuse": [(0,.16,"glass",440,475,.33),(.075,.2,"glass",659,687,.32),(.167,.2,"bell",880,880,.4)],
    "deal": [(0,.097,"wind",530,920,.24),(.053,.18,"glass",660,660,.42),(.13,.25,"glass",989,990,.31)],
    "guard": [(0,.124,"wood",266,234,.34),(.058,.25,"wind",380,820,.21),(.11,.21,"bell",659,660,.31),(.184,.28,"glass",996,996,.31)],
    "hit": [(0, .094, "wood", 246, 131, .58), (0, .07, "wind", 470, 238, .18)],
    "hit_alt": [(0, .083, "wood", 329, 174, .5), (0, .073, "wind", 495, 262, .19)],
    "life": [(0,.13,"bell",523,535,.36),(.067,.235,"glass",784,820,.37)],
    "contact": [(0,.077,"wood",410,270,.44),(.029,.114,"wood",252,171,.38),(.03,.08,"wind",430,200,.14)],
    "victory": [(0,.23,"bell",392,392,.37),(.09,.20,"glass",587,587,.32),(.17,.25,"glass",784,784,.32),(.25,.31,"glass",1047,1047,.33),(.25,.29,"bell",659,659,.26)],
    "defeat": [(0,.14,"wood",302,226,.38),(.115,.25,"bell",261.63,261,.39),(.19,.25,"bell",196,196,.27)],
    "warn": [(0,.12,"pulse",772,702,.47),(.144,.19,"pulse",678,598,.41),(.01,.22,"wind",315,490,.18)],
    "shield": [(0,.19,"bell",335,335,.42),(.004,.18,"wind",445,505,.17),(.047,.16,"glass",501,434,.27)],
}
def clip(voices: list[tuple], seed: int, level: float) -> bytes:
    duration = max(onset + tail for onset, tail, *_ in voices) + .017
    mix = [0.] * math.ceil(duration * SR)
    rng = random.Random(seed)
    for start, length, tone, hz0, hz1, amp in voices:
        noise = phase = 0.0
        start_n = round(start*SR)
        for n in range(math.floor(length * SR)):
            t = n / SR
            k = t / length
            r = rng.uniform(-1,1)
            a = min(1., t/.009)
            z = min(1., max(0., (length-t)/.026))
            env = (a*a*(3-2*a))*(z*z*(3-2*z))
            env *= math.exp(-(4.8 if tone=="wood" else 2.2 if tone=="wind" else 1.6)*k)
            hz = hz0 * ((hz1/hz0)**k)
            phase += TAU*hz / SR
            if tone == "glass":
                v = .73*math.sin(phase) + .17*math.exp(-3*k)*math.sin(phase*2.008) + .08*math.sin(phase*3.21)
            elif tone == "bell":
                v = .64*math.sin(phase) + .19*math.sin(phase*1.505) + .10*math.exp(-3*k)*math.sin(phase*2.69)
            elif tone == "pulse":
                v = (.65*math.sin(phase) + .22*math.sin(phase*2))*(.85+.15*math.sin(TAU*16*t))
            elif tone == "wood":
                noise += .19*(r-noise)
                v = .71*math.sin(phase)+.15*math.sin(phase*1.505)+.24*math.exp(-10*k)*noise
            else:
                noise += .118*(r-noise)
                v = .76*(r-noise)*(.78+.22*math.sin(phase))
            mix[start_n+n] += amp * env * v
    d = sum(mix)/len(mix)
    # Smooth DC correction (exact silent endpoints), no click insertion.
    for n,v in enumerate(mix):
        mix[n] = v-d*math.sin(math.pi*n/(len(mix)-1))**2
    peak = max(abs(v) for v in mix)
    assert 0 < peak < 1.0
    gain = level / peak
    data = struct.pack(f"<{len(mix)}h", *(round(v*32767*gain) for v in mix))
    with io.BytesIO() as out:
        with wave.open(out, "wb") as wav:
            wav.setparams((1,2,SR,0,"NONE","not compressed"))
            wav.writeframes(data)
        return out.getvalue()

def warning_clip(pitches: list[tuple], length: float, amp: float) -> bytes:
    # Two ascending pulses: short high response for an immediate dodge, a
    # slower low register for boss arrival. Keep zero endpoints and headroom.
    out = []
    for i in range(round(SR*length)):
        tt = i/SR
        sample = 0.
        for delay, dur, f0, f1 in pitches:
            x = tt-delay
            if x < 0 or x >= dur:
                continue
            u = x/dur
            theta = 2*math.pi*(f0*x+(f1-f0)*x*x/(2*dur))
            env = min(1., u/.12, (1-u)/.28)
            sample += amp*env*(.79*math.sin(theta)+.21*math.sin(theta*2))
        out.append(round(sample*32767))
    with io.BytesIO() as stream:
        with wave.open(stream, "wb") as wav:
            wav.setparams((1,2,SR,0,"NONE","PCM"))
            wav.writeframes(struct.pack("<"+"h"*len(out),*out))
        return stream.getvalue()

def make(root: Path):
    native = root/"app/src/main/assets/virus/cues"
    web = root/"app/src/main/assets/puzzles/pulse"
    native.mkdir(parents=True,exist_ok=True)
    web.mkdir(parents=True,exist_ok=True)
    for i,(name,recipe) in enumerate(NATIVE.items()):
        (native/(name+".wav")).write_bytes(clip(recipe,310+i,.53 if "ready" in name else .58 if "success" in name else .50))
    for name,pitches,length,amp in [
        ("dodge_warning",[(.016,.085,740.,900.),(.117,.099,1030.,1330.)],.228,.48),
        ("boss_arrival",[(.010,.140,185.,228.),(.160,.181,235.,303.)],.365,.52),
    ]:
        (native/(name+".wav")).write_bytes(warning_clip(pitches,length,amp))
    # The wrapper template is the authored top of audio.js before GENERATED marker.
    js = web/"audio.js"
    marker = "// GENERATED PULSE PCM BANK (scripts/make_game_cues.py):"
    pre = js.read_text(encoding="utf-8").split(marker,1)[0].rstrip()+"\n"
    bank = {name:base64.b64encode(clip(recipe,410+i,.51 if name=="victory" else .45)).decode("ascii")
        for i,(name,recipe) in enumerate(WEB.items())}
    import json
    js.write_text(pre+marker+"\nconst BANK = "+json.dumps(bank,indent=2)+";\n})(typeof window === 'object' ? window : globalThis);\n",encoding="utf-8",newline="\n")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("staging_root",type=Path)
    make(parser.parse_args().staging_root.resolve())
