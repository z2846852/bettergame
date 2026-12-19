#!/usr/bin/env python3
"""Authoring source for the original offline Virus secondary-weapon accent atlas.

Run from any folder with Pillow 12+: python scripts/render-virus-weapon-stamps.py
No external art or fonts. UI sharp contours are rendered separately in VirusWeaponArt.
"""
from math import cos, sin, pi
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

CELL, SCALE = 96, 4
PALETTES = [
    ((151, 89, 255), (235, 217, 255)),     # seven-way scatter
    ((255, 148, 43), (255, 244, 196)),     # missile flare
    ((55, 219, 247), (208, 253, 255)),     # lens aperture
    ((255, 191, 73), (255, 251, 180)),     # lightning fork
    ((126, 71, 250), (235, 204, 255)),     # gravitational lens
    ((86, 194, 255), (232, 252, 255)),     # crystal
    ((243, 104, 184), (255, 215, 242)),    # fission leaves
    ((58, 231, 172), (206, 255, 236)),     # turret lattice
    ((196, 111, 245), (247, 226, 255)),    # crescent blades
]


def rgb(color, opacity):
    return (*color, opacity)


def point(angle, radius, origin=(48, 48)):
    return (origin[0] + cos(angle) * radius, origin[1] + sin(angle) * radius)


def tile(kind):
    hue, core = PALETTES[kind]
    hard = Image.new("RGBA", (CELL*SCALE, CELL*SCALE))
    d = ImageDraw.Draw(hard)

    def pts(points):
        return [(round(x*SCALE), round(y*SCALE)) for x, y in points]

    def line(points, width, color, opacity=210):
        d.line(pts(points), fill=rgb(color, opacity),
               width=max(1, round(width*SCALE)), joint="curve")

    def poly(points, color, opacity=185):
        d.polygon(pts(points), fill=rgb(color, opacity))

    def arc(origin, r, start, end, width, color, opacity=215, stretch=1):
        segments = max(8, round(abs(end-start)*10))
        points = [(origin[0]+r*cos(start+(end-start)*i/segments),
                   origin[1]+r*stretch*sin(start+(end-start)*i/segments))
                  for i in range(segments+1)]
        line(points, width, color, opacity)

    def diamond(center, angle, length, width, color, opacity=230):
        poly([point(angle,length,center),point(angle+pi/2,width,center),
              point(angle+pi,length*.64,center),point(angle-pi/2,width,center)],
             color, opacity)

    def star(center, outer, inner, width_phase=0, color=core, opacity=235):
        poly([point(j*pi/4+width_phase, outer if j%2==0 else inner,center)
              for j in range(8)],color,opacity)

    if kind == 0:
        for j in range(-3, 4):
            a = -pi/2 + j*.229
            tail, tip = point(a, 8,(48,67)),point(a,37-abs(j)*1.8,(48,67))
            line([tail,tip], 4, hue, 190)
            line([point(a,16,(48,67)),tip], 1.25, core, 231)
            diamond(point(a,44-abs(j)*1.8,(48,67)),a,4,2.1,core)
        arc((48,67),31,-2.42,-.73,1.6,hue)
        arc((48,67),37,-2.32,-.82,1.1,core,172)
    elif kind == 1:
        for j in range(8):
            a = j*pi/4+.175
            poly([point(a-.085,10),point(a,36 if j%2 else 42),point(a+.085,9)],
                 hue,205)
            line([point(a,12),point(a,23)],1.55,core,210)
        for j in range(3):
            a = j*pi*2/3+.13
            arc((48,48),34,a,a+1.24,3,hue)
            arc((48,48),30,a+.17,a+1.02,1.43,core,228)
        star((48,48),19,4)
    elif kind == 2:
        for side in [-1, 1]:
            poly([(48+side*7,22),(48+side*28,37),(48+side*39,64),
                  (48+side*18,57),(48+side*7,53)],hue,157)
            line([(48+side*6,20),(48+side*17,35),(48+side*22,54),(48+side*35,64)],
                 2.25,core)
            diamond((48+side*37,48),-pi/2,4,2,hue)
        arc((48,54),31,0,pi,2.6,hue)
        line([(48,9),(48,81)],2.2,core,253)
    elif kind == 3:
        branches = [[(49,49),(38,31),(42,23),(30,10)],
                    [(49,49),(62,37),(57,27),(72,14)],
                    [(49,49),(65,55),(69,64),(84,72)],
                    [(49,49),(42,62),(46,74),(34,86)],
                    [(49,49),(31,55),(25,48),(10,53)]]
        for i,b in enumerate(branches):
            line(b,4.6-i*.29,hue,178)
            line(b,1.54,core,228)
            x,y=b[2]; line([(x,y),(x+(-1)**i*8,y+7)],1.1,hue)
        star((49,49),18,5.5,.25)
    elif kind == 4:
        for j in range(3):
            for k in range(2):
                a=j*pi*2/3+k*.30
                r=16+k*12
                points=[point(a+q*.38,r+q*2.1) for q in range(8)]
                line(points,3 if not k else 1.8,hue,189-k*36)
                line(points[2:-2],1.2,core,201-k*37)
                diamond(point(a+2.5,r+17),a+4.01,3.6,1.43,core,188)
        arc((48,48),10,0,pi*2,1.9,core,212)
    elif kind == 5:
        for j in range(6):
            a=-pi/2+j*pi/3
            diamond(point(a,25),a,14,4.7,hue,179)
            line([point(a,7),point(a,39)],1.65,core,232)
            center=point(a,24)
            for sign in [-1,1]:
                line([center,point(a+sign*.64,12,center)],1.55,core,223)
            diamond(point(a,42),a,2.7,1.8,core)
        line([point(j*pi/3,22) for j in range(7)],1.6,hue,180)
    elif kind == 6:
        for j in range(3):
            a=-pi/2+j*2*pi/3
            poly([point(a,8),point(a-.46,20),point(a-.21,36),point(a,40),
                  point(a+.21,36),point(a+.46,20)],hue,197)
            line([point(a-.43,19),point(a,33),point(a+.43,19)],2.45,core,236)
            diamond(point(a,42),a,3.5,2.3,core)
            arc((48,48),29,a+.32,a+1.45,1.12,core,156)
        star((48,48),11,3,0,core,213)
    elif kind == 7:
        for j in [-1, 1]:
            for k in [-1, 1]:
                poly([(48+j*8,48+k*24),(48+j*20,48+k*35),
                      (48+j*34,48+k*26),(48+j*34,48+k*13),
                      (48+j*20,48+k*18)],hue,175)
                line([(48+j*15,48+k*27),(48+j*20,48+k*30),
                      (48+j*30,48+k*24),(48+j*30,48+k*17)],2.05,core,226)
                diamond((48+j*39,48+k*17),j*.37,3,2,core)
        line([point(j*pi/2,17) for j in range(5)],1.45,core,221)
    else:
        for j in range(3):
            a=j*2*pi/3
            outer=[point(a+i*.09,40) for i in range(15)]
            inner=[point(a+i*.09,40-(sin(pi*i/14)*9)) for i in range(14,-1,-1)]
            poly(outer+inner,hue,221)
            arc((48,48),41,a+.25,a+1.17,1.75,core,235)
            arc((48,48),30,a+.31,a+1.02,1.15,core,169)
            diamond(point(a+1.24,38),a+2.76,4.5,1.9,core)

    # Blur only alpha and tint the diffusion. This avoids dark fringes on transparency.
    glow = Image.new("RGBA", hard.size, rgb(hue, 0))
    glow.putalpha(hard.getchannel("A").filter(ImageFilter.GaussianBlur(3*SCALE))
                  .point(lambda a: min(175, int(a*1.25))))
    # Keep two fully transparent pixels between atlas neighbors under bilinear sampling.
    stamp = Image.alpha_composite(glow,hard).resize((CELL, CELL), Image.Resampling.LANCZOS)
    stamp.paste((0,0,0,0),(0,0,CELL,2))
    stamp.paste((0,0,0,0),(0,CELL-2,CELL,CELL))
    stamp.paste((0,0,0,0),(0,2,2,CELL-2))
    stamp.paste((0,0,0,0),(CELL-2,2,CELL,CELL-2))
    return stamp


def main():
    sheet = Image.new("RGBA",(CELL * len(PALETTES),CELL))
    for i in range(len(PALETTES)):
        sheet.paste(tile(i),(i*CELL,0))
    out = Path(__file__).resolve().parents[1]/"app/src/main/assets/virus/spectacle/weapon/weapon-stamps-v1.png"
    out.parent.mkdir(parents=True,exist_ok=True)
    sheet.save(out,format="PNG",optimize=True)


if __name__ == "__main__":
    main()
