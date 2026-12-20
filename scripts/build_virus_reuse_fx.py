#!/usr/bin/env python3
"""Original animated combat atlases: authored geometry, deterministic particles, no external art."""
from __future__ import annotations

import argparse
import hashlib
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

COLS, ROWS = 5, 4
ROOT = Path(__file__).resolve().parents[1]
# Use real game FX IDs. Telegraphs (ring/entry) deliberately stay in the game's vector layer.
# ID: concept, RGB low / luminous edge / reflected color
FX = {
    0: ("ion rupture", (12, 144, 173), (131, 255, 227), (122, 114, 255)),
    2: ("hit glint", (135, 120, 255), (249, 246, 255), (86, 220, 244)),
    3: ("muzzle plasma", (18, 147, 218), (205, 255, 249), (123, 108, 255)),
    5: ("gravity well", (92, 54, 211), (224, 185, 255), (57, 204, 247)),
    6: ("frost lattice", (7, 147, 216), (220, 254, 255), (99, 164, 255)),
    7: ("overdrive flame", (225, 75, 64), (255, 238, 162), (253, 127, 182)),
    8: ("shield assembly", (10, 168, 155), (198, 255, 220), (110, 171, 255)),
    10: ("wing unfold", (133, 76, 222), (219, 204, 255), (118, 248, 249)),
    11: ("power-up crown", (176, 127, 34), (255, 241, 150), (109, 228, 230)),
    12: ("spread fan", (104, 55, 231), (236, 214, 255), (110, 233, 255)),
    13: ("missile release", (164, 76, 30), (255, 227, 155), (125, 210, 230)),
    14: ("laser conduit", (9, 127, 231), (178, 252, 255), (133, 143, 255)),
    15: ("chain filaments", (178, 131, 3), (255, 244, 175), (168, 236, 255)),
    16: ("gravity aperture", (114, 53, 225), (230, 178, 255), (94, 221, 255)),
    17: ("frost blossom", (21, 131, 224), (214, 254, 255), (125, 156, 255)),
    18: ("fission cascade", (182, 59, 141), (255, 203, 237), (255, 179, 101)),
    19: ("turret actuation", (8, 151, 127), (190, 255, 212), (61, 180, 246)),
    20: ("blade sweep", (123, 69, 205), (235, 220, 255), (132, 254, 221)),
    21: ("missile impact", (185, 73, 34), (255, 239, 169), (255, 132, 116)),
    22: ("fission impact", (186, 55, 145), (255, 212, 243), (168, 171, 255)),
    23: ("shield fracture", (37, 148, 236), (235, 253, 255), (111, 254, 226)),
    24: ("boss core break", (169, 97, 40), (255, 243, 185), (161, 130, 255)),
}
PI = np.pi
TAU = np.pi * 2


def polar_delta(a, b):
    return (a - b + PI) % TAU - PI


def clip(a):
    return np.clip(a, 0, 1)


def gauss(q):
    return np.exp(-q * q)


def draw_frame(kind, variant, n, t, rnd, grids):
    p = FX[kind]
    x, y, r, a = grids
    # Fields hold linear compositing masks, colored as warmth/edge/scatter.
    g = np.zeros_like(x)
    h = np.zeros_like(x)
    o = np.zeros_like(x)
    d = 1 - (1 - t) ** 2.2
    fade = .25 + .75 * (1 - t) ** .68
    # Same event, distinct authored geometry. Neutral #1 reads against warm arenas;
    # phase B emphasizes a different silhouette, not merely a color swap.
    twist = .21 if variant == 0 else -.36
    strand = kind % 3
    grain = .82 + .18 * (np.sin(x*109+y*37+t*13)+np.sin(y*91-x*19+t*7)) * .5
    rip = 1 + .055*np.sin(23*a+19*r-t*12) + .032*np.sin(43*a+11*r-t*9)

    def cut(mask, w=.42, k=.70, e=.27):
        nonlocal g, h, o
        g += mask*w; h += mask*k; o += mask*e

    def track(radius, angle, span, thick, energy, wobble=.0):
        da = polar_delta(a, angle) / span
        dr = r - radius* rip - wobble * np.sin(a*6+t*3)
        f = gauss(da**2) * clip(1 - np.abs(da)*.34)
        cut(f * gauss(dr/(thick*3.1)) * energy, .48, .10, .36)
        cut(f * gauss(dr/thick) * energy, .20, .79, .18)
        cut(f * gauss((dr-thick*1.95)/(thick*.63)) * energy, .04, .20, .40)

    def ray(angle, lo, hi, width, energy):
        nonlocal g, h, o
        dot = x*np.cos(angle)+y*np.sin(angle)
        normal = x*np.sin(angle)-y*np.cos(angle)
        along = clip((dot-lo)*19) * clip((hi-dot)*11)
        # Taper out: crystalline rays instead of identical blurred rectangles.
        dist = normal/(width*(.32+.68*clip((hi-dot)/max(.03,hi-lo))))
        cut(along*gauss(dist*.32)*energy, .49, .08, .20)
        cut(along*gauss(dist)*energy, .30, .65, .24)

    if kind in (0, 2, 18, 21, 22, 24):
        rays = {0: 6, 2: 4, 18: 7, 21: 6, 22: 8, 24: 10}[kind] + variant*2
        outer = {2: .56, 24: .86, 21: .77}.get(kind, .73)
        inner = (.085 + d*.31) if kind != 2 else .025 + d*.07
        for id in range(rays):
            aa = id*TAU/rays+twist
            energy = (.86 - .34*((id*7)%5)/5)*fade
            ray(aa, inner, outer*(.39 + .55*d) * (1 + .08*np.cos(id)), .024 - .009*d, energy)
            if kind not in (2,18) and id % 2 == 0:
                track(.20+.49*d, aa+.12, (.19 if variant else .13), .012+.004*(id%2), energy*.74, .014)
        pockets = .58+.25*np.sin(a*rays + t*8) + .17*np.sin(a*(rays+3)-t*9)
        puff = gauss((r-(.13+d*.29))/(.15+d*.05)) * pockets * fade
        cut(puff, .44, .06, .37)
        cut(gauss(r/(.18+.08*d))*(1-t)**3, .72, .68, .18)
    elif kind in (3, 7, 12, 13, 19):
        # Local muzzle atlas points upward. Side-weapon launch fans have a different count
        # and pivot; they do not represent the entire hitbox/attack range.
        count = {3: 3, 7: 7, 12: 7, 13: 5, 19: 4}[kind] + variant*2
        width = {3: .54, 7: 1.15, 12: .93, 13: .63, 19: .84}[kind]
        arc = np.linspace(-width, width, count)
        offset = .07 * (1 if variant else -1)
        for id, aa in enumerate(arc):
            if variant and kind == 19 and id in (1,count-2):
                continue
            ray(aa-PI*.5+offset, (.02+d*.12)*(.6 if kind == 13 else 1),
                (.42+d*.43) * (1 - .25*abs(aa)/width), .022+.009*(id%2), fade)
            if id % 2 == 0 and kind != 3:
                track(.30 + d*.29, aa-PI*.5+offset, .15,.015,.52*fade)
        core = gauss(x/(.19+d*.07)) * gauss((y+.030+d*.22)/(.23+t*.08))
        cut(core * clip(1-abs(x)*.66) * fade, .62,.32,.21)
        cut(gauss(x/.095)*gauss((y+.12+d*.23)/(.13+t*.07))*(1-t)**.70, .12,.86,.12)
    elif kind in (14, 15):
        # The source axis is vertical. The game places the sprite across actual endpoints,
        # never at an invented auto-aim location.
        all_y = clip((.91-np.abs(y))*(12 if kind == 14 else 19))
        for j in range((5 if kind == 15 else 3)+variant):
            ph = (j+1)*1.677+variant*.65
            wave = (np.sin(y*(7+j*2)+ph+t*(8+j)) +
                    .26*np.sin(y*(22+j*4)-t*14+ph))
            offset = wave * (.11+j*.070 if kind == 15 else .045+j*.027) * (.49+.51*(1-t))
            half = .027 if kind == 15 else .09
            base = gauss((x-offset)/(half+j*.021))*all_y
            cut(base*fade, .29/(1+j*.20), .14, .28)
            cut(gauss((x-offset)/(half*.36+.006*j))*all_y*fade,
                .07,.46/(1+j*.31),.13)
        if kind == 14:
            cut(gauss(x/.32)*all_y*fade, .51, .28, .15)
    elif kind in (5,16):
        for j in range(3+variant):
            angle = a+j*TAU/(3+variant)-twist-t*1.3
            arm = polar_delta(angle, (.26+r*(2.5+variant))*PI)
            b = .31+.30*(1-d*.63)
            gr = gauss((r-b)/(.23-.08*d))*gauss(arm/.33)
            cut(gr*fade, .70,.40,.48)
            cut(gr*gauss(arm/.08)*fade, .13,.79,.24)
        cut(gauss((r-(.20+.13*d))/.025)*fade*.65,.12,.58,.47)
        cut(gauss(r/.35)*clip(r*3.5)*fade,.17,.02,.21)
    elif kind in (6,17):
        spokes = 6 + variant*2
        for j in range(spokes):
            aa = (j*TAU/spokes)+twist+(.18*d if kind==17 else -.11*d)
            kx, ky = np.cos(aa), np.sin(aa)
            forward, side = x*kx+y*ky, -x*ky+y*kx
            length = .33+.48*d
            ridge = clip((forward-.08)*9)*clip((length-forward)*12)
            branch = gauss((np.abs(side)-(.04+np.maximum(0,(forward-.22))*.39))/.018)
            cut(gauss(side/.061)*ridge*fade,.44,.10,.53)
            cut((gauss(side/.017)*ridge + .57*branch*ridge)*fade,.18,.77,.24)
            track(.38+.26*d,aa + PI/spokes,.098,.014,fade*.56)
        cut(gauss((r-(.15+d*.27))/.09)*fade, .35,.12,.40)
    elif kind in (8,23):
        sides = 6+variant*2
        radius = .43+.24*d
        # Hex segments build inward; fracture fragments peel out with visible gaps.
        step = TAU/sides
        for j in range(sides):
            ang = j*step + twist + d*.20
            proj = x*np.cos(ang)+y*np.sin(ang)
            across = -x*np.sin(ang)+y*np.cos(ang)
            span = radius*np.tan(PI/sides)
            delta = (.13*d*(.53+j%2) if kind==23 else -.15*(1-d))
            core = gauss((proj-radius-delta)/.024)*clip((span*(.61 if kind==23 else .95)-np.abs(across))*19)
            glow = gauss((proj-radius-delta)/.078)*clip((span*1.13-np.abs(across))*11)
            cut(glow*fade,.60,.07,.29)
            cut(core*fade,.13,.86,.27)
            cut(core*gauss((across-span*.35)/(span*.44))*fade, .26,.41,.42)
        cut(gauss((r-radius*.78)/.21)*fade,.16,.03,.18)
    elif kind in (10,11):
        # Crescents frame the ship instead of drawing a faux hazard circle.
        for sig in (-1,1):
            for i in range((3 if kind==10 else 4)+variant):
                ang = (0 if sig==1 else PI) + sig * (i*.19+.35+(1-d)*.37)
                track(.27+.14*i + .10*d, ang, .32-.025*i, .014, (.88-i*.12)*fade, .018)
                if i < 3: ray(ang-(.45 if sig < 0 else -.45), .20+.06*i,.48+.14*i,.014,fade*.50)
        if kind==11:
            for j in range(5): ray(-PI*.5+(j-2)*.24,.15,.60+.08*d,.015,fade*.67)
        cut(gauss(r/.35)*fade,.27,.12,.27)
    elif kind==20:
        # Open swept slashes; their shape differs from lock-on/hazard contours.
        for j in range(3+variant):
            angle = -2.35 + d*2.35 - j*.72
            track(.52+j*.071, angle, .58+.04*j, .021-.003*j, fade*(.98-.19*j), .023)
        cut(gauss(polar_delta(a,-2.16+d*2.18)/.56)*gauss((r-.55)/.18)*fade,.46,.12,.37)

    # Detailed drifting heat/plasma granules follow the illuminated geometry. No
    # random texture in transparent areas or unchanging backdrop just to fill bytes.
    details = .68 + .18*np.sin((r*145 + a*10) + t*8 + np.sin(x*143)*.7) + .14*np.sin(y*99-x*65+t*11)
    g *= clip(.60 + .55 * details)
    o *= clip(grain)
    h *= .80 + .20 * details
    apodize = clip((.984 - np.maximum(np.abs(x),np.abs(y)))*15)
    # Build highlights/underpainting in alpha-bearing, straight color channels.
    a1, a2, a3 = [clip(z*apodize) for z in (g,h,o)]
    alpha = clip((a1*.54 + a2*.81 + a3*.45) * 1.07)*.96
    balance = np.maximum(.001,a1+.96*a2+.76*a3)
    rgb = [(a1*p[1][k]+a2*.96*p[2][k]+a3*.76*p[3][k])/balance for k in range(3)]
    result = Image.fromarray(np.uint8(np.stack([*rgb,alpha*255],axis=-1)))
    # Only emit anchored debris: same paths evolve over frames. Make the sparks
    # shaped, bright and sparse, not full-screen noise.
    detail = Image.new("RGBA", (n,n))
    ink = ImageDraw.Draw(detail)
    beam = kind in (14,15)
    launch = kind in (3,7,12,13,19)
    for i, (a0,d0,span,w,j) in enumerate(rnd):
        angle = -PI*.5 + a0*.34 if launch else a0
        dist = (.1+d0*d*(.77 if kind != 3 else .51)) if not beam else d0*.63
        theta = angle + (d*.42*j if kind in (5,16,20,24) else .07*d*j)
        sx = np.cos(theta)*dist
        sy = np.sin(theta)*dist
        if beam:
            sx = np.sin(theta)*dist*.64; sy=np.cos(theta)*dist*1.18
        # Shape is a tapered fragment/flare, not a dot.
        dx,dy = np.cos(theta),np.sin(theta)
        size = span*(.72+.28*np.sin(t*4+i*.29))*(1-.37*t)
        th = w*(1-.5*t)
        def pix(qx,qy):
            return ((sx+qx)*n*.5+n*.5,(sy+qy)*n*.5+n*.5)
        color = p[2] if i%4==0 else p[3] if i%3==0 else p[1]
        alpha = int((75+80*(i%3)*.5)*fade*clip((t+.1)*3))
        ink.polygon([pix(dx*size,dy*size),pix(-dy*th,dx*th),
                     pix(-dx*size*.48,-dy*size*.48),pix(dy*th,-dx*th)],fill=(*color,alpha))
    return Image.alpha_composite(result, detail)


def build(args):
    kind, variant, n, quality, out, previews = args
    q = np.linspace(-1,1,n,dtype=np.float32)
    x,y = np.meshgrid(q,q)
    grids = (x,y,np.hypot(x,y),np.arctan2(y,x))
    rng = np.random.default_rng(kind*17+variant*197+19)
    specs = list(zip(rng.uniform(-PI,PI,26+7*variant),
                     rng.uniform(.14,.90,26+7*variant),rng.uniform(.009,.058,26+7*variant),
                     rng.uniform(.004,.016,26+7*variant),rng.uniform(-1,1,26+7*variant)))
    sheet = Image.new("RGBA",(COLS*n,ROWS*n))
    for f in range(COLS*ROWS):
        t = .02 + .94*f/(COLS*ROWS-1)
        result = draw_frame(kind,variant,n,t,specs,grids)
        sheet.paste(result, (f%COLS*n,f//COLS*n))
        if f == 6 and previews:
            result.thumbnail((144,144),Image.Resampling.LANCZOS)
            result.save(Path(previews)/f"{kind:02}-{variant}.png")
    name = f"fx-{kind:02}-{variant}.webp"
    f = out / name
    sheet.save(f,"WEBP",lossless=False,quality=quality,method=4,alpha_quality=100,exact=False)
    return {
        "path":name,"bytes":f.stat().st_size,"kind":kind,
        "concept":FX[kind][0],"variant":variant,"sha256":hashlib.sha256(f.read_bytes()).hexdigest(),
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out",type=Path,default=ROOT/"app/src/main/assets/virus/reuse/fx")
    parser.add_argument("--cell",type=int,default=320)
    parser.add_argument("--quality",type=int,default=91)
    parser.add_argument("--workers",type=int,default=3)
    parser.add_argument("--preview-dir",type=Path)
    parser.add_argument("--ids",type=int,nargs="+",default=list(FX))
    args = parser.parse_args()
    if args.cell%4 or args.cell<128:
        parser.error("--cell must be a multiple of four and at least 128")
    args.out.mkdir(parents=True,exist_ok=True)
    if args.preview_dir:
        args.preview_dir.mkdir(parents=True,exist_ok=True)
    work = [(kind,v,args.cell,args.quality,args.out,args.preview_dir) for kind in args.ids for v in range(2)]
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        entries = list(pool.map(build,work))
    if args.ids == list(FX):
        (args.out/"catalog.json").write_text(json.dumps({
            "format": "webp sprite sheet, row-major, centered",
            "cols":COLS,"rows":ROWS,"cell_px":args.cell,"entries":entries,
        },indent=2)+"\n",encoding="utf-8")
    print(f"{len(entries)} original atlases, {sum(x['bytes'] for x in entries):,} bytes")
    for x in entries: print(f"{x['path']} {x['bytes']}")
    if args.preview_dir:
        # The check sheet is developer-only and never copied into app assets.
        preview = Image.new("RGB",(6*180,((len(entries)+5)//6)*177),(14,22,32))
        ink = ImageDraw.Draw(preview)
        for i,x in enumerate(entries):
            lx = i%6*180; ly = i//6*177
            with Image.open(args.preview_dir / f"{x['kind']:02}-{x['variant']}.png") as sprite:
                preview.paste(sprite,(lx+18,ly+2),sprite)
            ink.text((lx+7,ly+147),f"{x['concept']} [{x['variant']+1}]",fill=(205,224,233))
        preview.save(args.preview_dir/"all.png")


if __name__=="__main__":
    main()
