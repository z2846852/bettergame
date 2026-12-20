#!/usr/bin/env python3
"""Original, deterministic Virus Reuse arena artwork. Rebuild with Python/Pillow/NumPy.

Each screen has a far painted location, and a confined near-edge transparent
layer; both are used in live gameplay. Nothing is sampled from stock artwork.
"""
from pathlib import Path
import argparse
import concurrent.futures
import math
import random

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "app/src/main/assets/virus/reuse/arena"
W, H = 1080, 1920
BASE_W, BASE_H = 450, 800
TAU = math.tau
# Eight distinct location types; each district is four individually laid out
# routes. Order is intentionally aligned with the first eight Normal levels.
GROUPS = [
    ("terminus", (9, 17, 34), (36, 99, 135), (101, 193, 214), (215, 149, 98)),
    ("kiln", (23, 12, 21), (130, 50, 37), (219, 133, 71), (137, 183, 197)),
    ("speleotheme", (17, 12, 37), (83, 60, 144), (172, 142, 223), (104, 173, 194)),
    ("transect", (8, 24, 27), (32, 99, 85), (91, 199, 157), (165, 201, 111)),
    ("flywheel", (28, 14, 33), (110, 53, 117), (189, 113, 178), (115, 163, 205)),
    ("holdfast", (19, 20, 24), (94, 103, 116), (157, 184, 194), (218, 180, 90)),
    ("ion-tide", (11, 16, 38), (56, 76, 158), (104, 165, 218), (199, 123, 170)),
    ("tundra", (7, 22, 32), (45, 99, 124), (146, 196, 205), (106, 175, 164)),
]
LAYOUTS = [
    ((.84,.26,.95),(.16,.56,.67),(.91,.42,1.08),(.20,.25,1.13)),
    ((.17,.54,1.03),(.85,.34,.86),(.16,.20,1.12),(.85,.56,1.03)),
    ((.85,.29,1.08),(.17,.38,.86),(.88,.52,1.12),(.15,.26,1.10)),
    ((.14,.47,1.05),(.83,.53,.85),(.13,.25,1.02),(.88,.32,1.11)),
    ((.84,.59,1.07),(.16,.34,.84),(.85,.43,1.05),(.15,.55,1.13)),
    ((.16,.22,1.02),(.88,.46,.94),(.16,.52,.86),(.88,.28,1.15)),
    ((.83,.41,1.03),(.13,.40,1.05),(.88,.20,.89),(.16,.54,1.17)),
    ((.16,.35,1.04),(.85,.23,1.05),(.13,.47,.95),(.90,.55,1.09)),
]


def mix(a, b, amount):
    return tuple(round(x+(y-x)*amount) for x,y in zip(a,b))


def fnoise(rng, w, h, nx, ny):
    data = rng.random((ny,nx), dtype=np.float32)
    return np.asarray(Image.fromarray(data).resize((w,h),Image.Resampling.BICUBIC))


class Ink:
    def __init__(self, im, x=0, y=0, facing=1, scale=1):
        self.q=ImageDraw.Draw(im, "RGBA" if im.mode == "RGB" else None)
        self.x, self.y, self.direction, self.scale=x,y,facing,scale
        self.s = W/BASE_W

    def pt(self, v):
        return ((self.x+self.direction*self.scale*v[0])*self.s,
                (self.y+self.scale*v[1])*self.s)

    def line(self, points, color, width=1):
        self.q.line(list(map(self.pt, points)), fill=color,
                    width=max(1, round(width*self.s*self.scale)), joint="curve")

    def poly(self, points, color):
        self.q.polygon(list(map(self.pt, points)), fill=color)

    def circle(self,x,y,r,color):
        xx,yy=self.pt((x,y))
        rr=r*self.s*self.scale
        self.q.ellipse((xx-rr,yy-rr,xx+rr,yy+rr),fill=color)

    def arc(self,x,y,rx,ry,col,width=1,begin=0,end=TAU):
        steps=max(8,int(80*abs(end-begin)/TAU))
        points=[(x+rx*math.cos(t),y+ry*math.sin(t))
            for t in (begin+(end-begin)*k/steps for k in range(steps+1))]
        self.line(points,col,width)


def atmosphere(index,g,variant,ax,ay):
    _,dark,mid,light,trim = GROUPS[g]
    x = np.arange(W,dtype=np.float32)[None,:] / W
    y = np.arange(H,dtype=np.float32)[:,None] / H
    rng=np.random.default_rng(907303+611*index)
    coarse=fnoise(rng,W,H,7,9)
    eddy=fnoise(rng,W,H,24,32)
    granular=fnoise(rng,W,H,120,190)
    grain=fnoise(rng,W,H,480,750)
    # Volumetric matter at several physical scales. Reflected light follows
    # the material, never a full-field line competing with danger telegraphs.
    axial = np.exp(-(((x-ax)*2.1)**2+((y-ay)*2.5)**2))
    edge=np.clip(abs(x-.5)*2,0,1)**1.22
    a=x*(2.2+g*.6)+y*(1.9+(g%3)*1.3)+coarse*.65+eddy*.14
    strata=(.5+.5*np.cos(a*TAU+variant*1.3))**(1.7+(g%4)*.36)
    silt=np.clip(.54*coarse+.31*eddy+.15*granular,0,1)
    relief=.54*eddy+.33*granular+.13*grain
    density=np.clip(.15+.48*silt+.18*strata+.19*relief,0,1)
    reflected=(.24+.54*edge+.22*axial)*(.30+.50*density)
    tiny=grain-.5
    output=np.empty((H,W,3),np.uint8)
    for k in range(3):
        value=dark[k]*(.57+.27*edge)
        value=value+(mid[k]-dark[k])*(reflected*.54 + (.04+.09*axial)*strata*silt)
        value=value+light[k]*(relief-.5)*(.085+.08*edge) + trim[k]*(tiny*.038)*(edge+.25)
        value=value+(trim[k]-dark[k])*axial*(.055+.065*eddy)*(1-edge*.37)
        output[:,:,k]=np.clip(value,0,255).astype(np.uint8)
    return Image.fromarray(output, "RGB")


def stellar_geography(im, index, g, v, rng):
    _,dark,mid,light,trim=GROUPS[g]
    p=Ink(im)
    for j in range(320+g*35):
        xx=rng.uniform(0,450)
        yy=rng.uniform(48,800)
        size=rng.choice((.27,.39,.45,.60,.78,1.35))
        side=abs(xx-225)/225
        if rng.random()>.43+side*.57:
            continue
        col=light if j % 13 else trim
        p.circle(xx,yy,size,(*col,rng.randrange(18,100) if size>1 else rng.randrange(12,65)))
    for i in range(3):
        # Natural shelves or constructed edge silhouettes anchor scale. They're
        # laid out from the side in each variation, rather than a repeating mesh.
        for side in (-1,1):
            o=0 if side==1 else 450
            w=rng.randrange(26,94) + i*11
            pts=[(0,-12)]
            for j in range(13):
                yy=j*70-14
                xx=(w*(.47+.40*math.sin(j*.72+g+side+v*.8))
                    + rng.uniform(-17,26) + (4 if (j+v)%5 else 17))
                if g in (0,1,4,5) and j:
                    pts.extend([(pts[-1][0],yy-20),(xx,yy-20)])
                pts.append((xx,yy))
            p2=Ink(im,o,0,side)
            p2.poly(pts+[(0,830)],(*mix(dark,mid,.13+.07*i),38+i*16))
            p2.line(pts,(*mix(mid,light,.17),31+i*7),.48+i*.13)


def bevel(ink, pts, bare, gleam, dark):
    ink.poly([(x+5,y+7) for x,y in pts], dark)
    ink.poly(pts,bare)
    ink.line(pts[:3],gleam,1.15)


def structures(im, g, v, ax, ay, z, rng):
    _,dark,mid,light,trim=GROUPS[g]
    facing=1 if ax<.5 else -1
    p=Ink(im,ax*450,ay*800,facing,z)
    bare=(*mix(dark,mid,.65),222)
    lit=(*mix(mid,light,.45),191)
    line=(*light,76)
    edge=(*dark,166)
    if g == 0:
        # Outwardly sweeping docking spars: station gates / data spokes / locks.
        for j in range(12):
            angle=(j-4)*(.101+v*.006)
            reach=80+j*2
            y=(j-6)*11
            pts=[(-21,y-7),(reach*.61,y+angle*reach*.52),
                 (reach,y+angle*reach),(reach+9,y+angle*reach+7),
                 (reach*.58,y+angle*reach*.55+11),(-21,y+9)]
            bevel(p,pts,bare,lit,edge)
            p.line(pts[1:4],line,.58)
            for k in range(3):
                x=reach*(.32+.17*k)
                p.circle(x,y+angle*x+2,1.4,(*trim,149))
        p.arc(0,0,48,70,lit,2.1,.10,2.7)
        p.arc(0,0,58,87,line,1.1,.23,2.8)
        p.line([(-44,-95),(1,-97),(25,-81),(36,-45)],lit,2)
    elif g == 1:
        # Foundry: towering, layered aluminium fins, orange heatsink seams.
        for j in range(9):
            x=-21+j*11
            y=(j%3)*27-107+v*5
            height=123+23*math.cos(j+v)
            pts=[(x,y),(x+18,y+13),(x+29,y+37),(x+25,y+height),(x+8,y+height+13),(x,y+height)]
            bevel(p,pts,bare,lit,edge)
            for k in range(5,round(height),9):
                p.line([(x+8,y+k+12),(x+16,y+k+15)],(*trim,60+(k%4)*18),1.2)
        for j in range(4):
            p.line([(-38,53+j*11),(17+j*4,63+j*11),(77+j*2,53+j*4),
                    (109,27+j*7)],(*light,53-j*6),2+j*.25)
    elif g == 2:
        # Mutually angled mineral plates with genuinely different silhouettes.
        for j in range(22):
            y=(j-11)*12
            x=rng.gauss(3,27)
            reach=rng.uniform(30,104)
            top=y-rng.uniform(24,70)
            pts=[(x-12,y+42),(x-28,y+4),(x,top),(x+reach,top+14),
                 (x+reach*.46,y+21),(x+reach*.18,y+52)]
            bevel(p,pts,(*mix(dark,mid,rng.uniform(.36,.79)),199),lit,edge)
            p.poly([pts[2],pts[3],pts[4],(x-4,y)],(*light,35+j%4*10))
            p.line([pts[3],(x-4,y),pts[0]],(*trim,77),1.2)
    elif g == 3:
        # Greenhouse: irregular glows, leaf-vein canopies and translucent stalks.
        for j in range(24):
            y=(j-12)*14
            x=rng.uniform(-22,30)
            extension=rng.uniform(22,87)
            width=rng.uniform(10,31)
            pts=[]
            for k in range(30):
                t=k/29
                pts.append((x+extension*t,y-28*t+13*t*t+math.sin(t*7+j)*5))
            p.line(pts,(*mid,150),width*.27)
            p.line(pts,(*light,88),width*.10)
            for k in range(2,27,5):
                x2,y2=pts[k]
                sign=1 if k%2 else -1
                dx=(width+4)*(1-k/34)
                p.line([(x2,y2),(x2+dx,y2+sign*dx*.51),(x2+dx*1.27,y2+sign*dx*.62)],(*trim,94),.81)
            p.circle(*pts[-1],1.6,(*trim,129))
    elif g == 4:
        # Nested flywheel, repeatable silhouette gives location identity even muted.
        for j in range(6):
            rr=94-j*11
            p.arc(1,0,rr,rr*1.06,(*mid,100),4.4,.03+j*.18,TAU-.58-j*.13)
            p.arc(1,0,rr,rr*1.06,(*light,59+j*7),1.05,-.21+j*.23,TAU-.68)
        for j in range(21):
            theta=j*TAU/21+v*.14
            p.line([(math.cos(theta)*64,math.sin(theta)*66),
                    (math.cos(theta+.024)*80,math.sin(theta+.024)*86),
                    (math.cos(theta)*100,math.sin(theta)*109)],lit,1.3)
        p.arc(1,0,33,38,(*trim,151),2.1)
        p.arc(1,0,21,24,(*trim,59),1.24)
    elif g == 5:
        # Shipbreaking yard: staggered scale and rails suggest cavernous depth.
        for j in range(11):
            x=-32+19*(j%3)
            y=(j-5)*20
            reach=111-(j%4)*17
            pts=[(x,y),(reach*.77,y-26),(reach*.93,y-23),(reach,y-6),
                 (reach-12,y+7),(x,y+13)]
            bevel(p,pts,bare,lit,edge)
            for k in range(5):
                u=8+k*14
                p.line([(x+u,y-3-u*.16),(x+u,y+5-u*.16)],(*trim,127),1.2)
        p.line([(-27,-117),(28,-96),(67,-49),(77,8),(70,74),(37,114)],lit,2.2)
    elif g == 6:
        # Ion tides through comb-shaped lens arrays.
        for j in range(16):
            y=(j-7)*12
            pts=[]
            end=rng.randrange(63,112)
            for k in range(46):
                t=k/45
                pts.append((end*t-21,y+29*math.sin(t*2.7+j*.14)+v*5*t))
            p.line(pts,(*light,19+j%4*7),3.7)
            p.line(pts,(*trim,57+j%3*12),1.12)
            p.circle(*pts[-1],2,(*light,97))
        for j in range(5):
            p.arc(3,0,48+j*8,50+j*9,line,1.2,-1.23,1.85)
    else:
        # Glacial escarpment: shear lines carry the scene along the edge.
        for j in range(20):
            y=(j-10)*12
            x=rng.uniform(-28,12)
            length=rng.uniform(36,124)
            pts=[(x-24,y-25),(x+length*.63,y-18-j*.5),
                 (x+length,y-4-j*.2),(x+length*.65,y+14),(x,y+30)]
            bevel(p,pts,(*mix(dark,mid,rng.uniform(.35,.76)),207),lit,edge)
            for k in range(3):
                p.line([(x+length*.39+k*7,y-14),(x+length*.73+k*5,y-7),
                        (x+length*.48+k*7,y+6)],(*trim,42+k*12),.9)
    # Registration marks are embedded in scenery, not large HUD copy.
    for j in range(5):
        p.line([(-19,127+j*5),(-12+j*4,127+j*5)],(*trim,79),.85)



def edge_lighting(im,g,v,ax,ay,z,rng):
    # A slow exposure gradient: luminous worldbuilding at the edges, dim and
    # low-frequency under the enemy lanes. Huge readable forms before details.
    _,dark,mid,light,trim = GROUPS[g]
    side = 1 if ax < .5 else -1
    glow = Image.new("RGB",(W,H))
    s = Ink(glow,ax*450,ay*800,side,z)
    for j in range(5):
        yd=(j-2)*42
        s.arc(0,yd,72+19*j,78+12*j,mix((0,0,0),light,.22),8,.13,2.77)
    if g in (0,1,4,5):
        for j in range(4):
            sx=-92+j*29
            s.line([(sx,-320),(sx+31,-159),(sx+66,-84),(sx+88,54),
                    (sx+35,240),(sx+12,451)],mix((0,0,0),trim,.11+j*.018),4)
    else:
        for j in range(5):
            s.arc(-94,20*j,183+j*31,302+j*20,mix((0,0,0),trim,.11+j*.02),6,-1.23,1.28)
    glow=glow.filter(ImageFilter.GaussianBlur(W/65))
    im.paste(ImageChops.screen(im,glow))
    a=Ink(im,ax*450,ay*800,side,z)
    if g in (0,1,4,5):
        for j in range(3):
            sx=-108+j*24
            line=[(sx,-286),(sx+32,-149),(sx+71,-86),(sx+94,30),
                  (sx+85,106),(sx+38,244),(sx+23,390)]
            a.line(line,(*light,54+j*12),1.2)
            for x,y in line[1:-1]:
                a.circle(x,y,1.9,(*trim,137))
                a.circle(x,y,.75,(*light,204))
    else:
        for j in range(7):
            a.arc(-106,j*16,152+j*13,187+j*25,(*light,36+j*3),.75,-1.41,1.40)
        for j in range(28):
            a.circle(rng.uniform(-15,96),rng.uniform(-180,220),rng.uniform(.5,2.0),(*trim,64))


def near_field(index,g,v,ax,ay,z,rng):
    _,dark,mid,light,trim=GROUPS[g]
    overlay=Image.new("RGBA",(W,H))
    p=Ink(overlay)
    for side in (-1,1):
        a=Ink(overlay,0 if side==1 else 450,0,side)
        sharp= g in (0,1,4,5)
        for j in range(6):
            y=(j*137+86*v+(0 if side==1 else 54))%804-12
            # At the rim only, each scene's nearby ribs, kelp, cliff or trail
            # continue the material language in a separate parallax plane.
            w=rng.uniform(13,43)+(8 if (side==1)==(ax<.5) else 0)
            h=rng.uniform(30,119)
            pts=[(-11,y-h*.39),(w*.52,y-h*.44),(w,y-h*.14),
                 (w*.91,y+h*.09),(w*.32,y+h*.48),(-11,y+h*.32)]
            if not sharp:
                pts=[pts[0],(w*.22,y-h*.55),(w*.63,y-h*.28),
                     (w*.78,y-h*.23),(w,y-h*.03),(w*.71,y+h*.23),pts[-1]]
            a.poly(pts,(*mix(dark,mid,.54),197))
            a.poly([pts[0],pts[1],pts[2],(w*.27,y+h*.08),pts[-1]],(*mix(dark,mid,.21),225))
            a.line(pts[1:-1],(*light,104),1.22)
            a.line([(w*.5,y-h*.22),(w*.69,y-h*.1),(w*.49,y+h*.1)],(*trim,76),1.0)
            for k in range(4):
                a.circle(w*(.26+.106*k),y+h*(.12-.07*k),.70+k*.17,(*light,107+k*7))
        for j in range(18):
            y=rng.uniform(36,760)
            x=rng.uniform(4,51)
            a.line([(x,y),(x+2.9,y-3),(x+7,y-3)],(*trim,rng.randint(30,107)),.72)
    return overlay


def save_one(im,path):
    im.save(path,"WEBP",lossless=True,method=4,exact=False)


def generate(index, dest):
    g,v=divmod(index,4)
    ax,ay,z=LAYOUTS[g][v]
    rng=random.Random(582049+index*151)
    im=atmosphere(index,g,v,ax,ay)
    stellar_geography(im,index,g,v,rng)
    edge_lighting(im,g,v,ax,ay,z,rng)
    structures(im,g,v,ax,ay,z,rng)
    overlay=near_field(index,g,v,ax,ay,z,rng)
    p=dest / f"field-{index}-depth.webp"
    q=dest / f"field-{index}-rim.webp"
    save_one(im,p)
    save_one(overlay,q)
    return p.stat().st_size+q.stat().st_size


def preview(dest):
    sheet=Image.new("RGB",(384,1360),(5,8,13))
    for k in range(32):
        p=dest / f"field-{k}-depth.webp"
        q=dest / f"field-{k}-rim.webp"
        if not (p.exists() and q.exists()): continue
        with Image.open(p) as depth,Image.open(q) as rim:
            scaled=depth.resize((96,170),Image.Resampling.LANCZOS)
            edge=rim.resize((96,170),Image.Resampling.LANCZOS)
            scaled.paste(edge,(0,0),edge)
            sheet.paste(scaled,(k%4*96,k//4*170))
    sheet.save(dest.parent/"arena-contact-review.jpg",quality=95)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--out",type=Path,default=OUT)
    parser.add_argument("--jobs",type=int,default=3)
    parser.add_argument("--ids",type=int,nargs="+",default=list(range(32)))
    parser.add_argument("--preview",action="store_true")
    args=parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    total=0
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
        futures={pool.submit(generate,k,args.out):k for k in args.ids}
        for fut in concurrent.futures.as_completed(futures):
            count=fut.result()
            total+=count
            print(f"{futures[fut]:02d}: {count:,}",flush=True)
    print(f"Total generated assets: {total:,} B")
    if args.preview: preview(args.out)


if __name__=="__main__":
    main()
