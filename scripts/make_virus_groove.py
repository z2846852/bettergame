#!/usr/bin/env python3
"""Author original percussion and two action stingers for the battle conductor. No samples/dependencies."""
import math, random, struct, wave
from pathlib import Path

OUT=Path(__file__).resolve().parents[1]/"app/src/main/assets/virus/groove"
SR=32000
TAU=math.tau

def render(voice):
    rng=random.Random(2941+voice)
    duration=(.245,.146,.169,.328,.092,.560,.620)[voice]
    n=round(SR*duration)
    pcm=[]
    low=prev=0.
    for i in range(n):
        t=i/SR
        noise=rng.uniform(-1,1)
        low+=.31*(noise-low)
        hp=noise-prev
        prev=noise
        if voice==0: # short round kick, upper octave audible on phone speakers
            phase=TAU*(66*t+1.93*(1-math.exp(-46*t)))
            v=(math.sin(phase)+.55*math.sin(phase*2.01)+.2*math.sin(phase*3.98))*math.exp(-17*t)+low*.23*math.exp(-85*t)
        elif voice==1: # rim on a hollow glass housing
            v=(.65*math.sin(TAU*465*t)+.44*math.sin(TAU*1207*t)+.23*math.sin(TAU*1853*t))*math.exp(-38*t)+hp*.35*math.exp(-72*t)
        elif voice==2: # two grains, decaying rather than continuous hiss
            env=math.exp(-43*t)+(.43*math.exp(-48*(t-.046)) if t>=.046 else 0)
            v=(.55*hp+.18*math.sin(TAU*3100*t)*math.sin(TAU*1840*t))*env
        elif voice==3: # lower, round membrane answering the proximity tell
            phase=TAU*(78*t+2.95*(1-math.exp(-20*t)))
            v=(math.sin(phase)+.46*math.sin(2.04*phase)+.18*math.sin(3.04*phase))*math.exp(-14*t)
        elif voice==4: # answering woodblock for the second part of the danger doublet
            v=(math.sin(TAU*527*t)+.28*math.sin(TAU*1633*t)+.21*low)*math.exp(-46*t)
        elif voice==5: # compressed intake, then the shell cracks open into a downward impact
            u=max(0,t-.053)
            inhale=math.sin(TAU*(220*t+2090*t*t))*.20*min(1,t/.039)*max(0,1-u/.014)
            ph=TAU*(63*u+3.7*(1-math.exp(-27*u)))
            v=inhale+min(1,u/.002)*(math.exp(-8.9*u)*(math.sin(ph)+.50*math.sin(1.98*ph))
                +.32*hp*math.exp(-36*u)+.33*low*math.exp(-12*u))
        else: # small collector bell answered by a softer upper glass fifth
            def bell(u,hz):
                if u<=0:return 0
                return min(1,u/.009)*math.exp(-9*u)*(math.sin(TAU*hz*u)
                    +.22*math.sin(TAU*hz*2.7*u)*math.exp(-7*u))
            v=bell(t,493.88)+.66*bell(t-.092,739.99)+.31*bell(t-.18,987.77)
        env=min(1,t/.0024,(n-1-i)/(SR*.010))
        pcm.append(v*env)
    top=max(abs(v) for v in pcm)
    return b''.join(struct.pack('<h',round(v/top*20800)) for v in pcm)

if __name__=="__main__":
    OUT.mkdir(parents=True,exist_ok=True)
    for i,name in enumerate(("kick","rim","shake","tom","click","core_blast","core_guard")):
        with wave.open(str(OUT/(name+".wav")),"wb") as w:
            w.setparams((1,2,SR,0,"NONE","not compressed"))
            w.writeframes(render(i))
