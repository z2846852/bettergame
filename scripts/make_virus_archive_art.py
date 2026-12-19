"""Reproducibly render the original Virus Archive Edition art, with no external inputs.
Python 3.10+, Pillow 10+, numpy. Run from any directory. --preview builds a small sheet.
"""
from pathlib import Path
import argparse
import concurrent.futures
import json
import math
import random
from PIL import Image, ImageChops, ImageDraw, ImageFilter
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "app/src/main/assets/virus/archive"
T = math.tau
PALETTES = [
    ((5,10,26), (24,84,119), (57,195,220), (182,248,255), (236,199,147)),
    ((23,10,24), (128,51,43), (255,139,65), (255,220,149), (91,190,224)),
    ((16,9,38), (62,43,123), (169,123,246), (229,211,255), (89,207,222)),
    ((3,18,29), (19,89,85), (57,203,159), (192,255,190), (111,161,250)),
    ((20,6,30), (111,33,90), (235,112,182), (255,207,239), (144,192,253)),
]
# Each artwork has a different landmark, viewing angle, and local lighting profile.
# x/y are portrait design coordinates (nominal 600 x 1000), not gameplay positions.
CATALOG = [
    [
        ("relay-approach", "dish", 466, 287, .98, -.22),
        ("mooring-vault", "dock", 159, 220, 1.04, -.32),
        ("moon-skimmer", "eclipse", 492, 284, 1.12, .21),
        ("shattered-array", "rake", 191, 176, 1.20, .17),
        ("farpoint-gate", "ring", 504, 310, .88, -.33),
    ],
    [
        ("collector-wing", "rake", 468, 226, .99, -.23),
        ("thermal-refinery", "dock", 132, 303, .9, .18),
        ("solar-limb", "eclipse", 481, 270, 1.03, .32),
        ("smelter-lock", "ring", 182, 288, .87, .31),
        ("heliostat-heart", "dish", 463, 294, 1.08, .11),
    ],
    [
        ("violet-foyer", "shards", 485, 234, .92, .1),
        ("split-shelf", "strata", 144, 230, 1.06, -.22),
        ("shock-geode", "caldera", 476, 301, .94, -.17),
        ("refraction-lane", "rake", 156, 217, .95, .15),
        ("prism-chapel", "shards", 504, 320, 1.23, .42),
    ],
    [
        ("kelp-slope", "kelp", 464, 308, .99, -.15),
        ("pelagic-vents", "caldera", 148, 243, .97, .16),
        ("noctiluca-fall", "falls", 495, 215, .95, -.33),
        ("shell-terrace", "strata", 164, 282, 1.16, .15),
        ("abyss-garden", "kelp", 445, 330, 1.19, .40),
    ],
    [
        ("signal-halo", "ring", 460, 254, .92, .20),
        ("breaker-stacks", "dock", 151, 210, 1.04, -.14),
        ("umbra-wake", "eclipse", 524, 280, 1.17, -.11),
        ("shear-stream", "falls", 125, 272, .86, .23),
        ("eventide-crown", "ring", 482, 257, 1.3, -.29),
    ],
]
TAGS = ["Scout", "Dart", "Bulwark", "Fission", "Mender", "Aegis", "Fuse", None, "Carrier"]
BOSS = ["Lancer", "Bastion", "Swarm", "Chimera", "Plague", "Mass", "Regrowth", "Mirror"]
ENEMY_COLORS = [(255,107,148),(101,210,255),(255,179,97),(182,129,255),(101,233,165),(80,235,248),(255,142,88),(255,208,122),(249,126,220)]
BOSS_COLORS = [(255,98,153),(255,170,92),(209,135,255),(243,224,119),(99,230,151),(130,145,255),(112,245,206),(249,142,223)]

def mix(a, b, t):
    return tuple(round(x+(y-x)*t) for x,y in zip(a,b))

def cubic(p0, p1, p2, p3, count=48):
    return [(u**3*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t**3*p3[0],
             u**3*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t**3*p3[1])
            for i in range(count+1) for t in (i/count,) for u in (1-t,)]

class Ink:
    def __init__(self,img,x=0,y=0,scale=1,angle=0):
        self.d=ImageDraw.Draw(img, "RGBA" if img.mode=="RGB" else None)
        self.x=x;self.y=y;self.s=scale
        self.cos=math.cos(angle)*scale;self.sin=math.sin(angle)*scale
    def p(self,x,y):
        return self.x+self.cos*x-self.sin*y, self.y+self.sin*x+self.cos*y
    def path(self,pts,col,w=1):
        self.d.line([self.p(*p) for p in pts], fill=col, width=max(1,round(w*self.s)), joint="curve")
    def poly(self,pts,col):
        self.d.polygon([self.p(*p) for p in pts],fill=col)
    def dot(self,x,y,r,col):
        x,y=self.p(x,y); rr=r*self.s
        self.d.ellipse((x-rr,y-rr,x+rr,y+rr),fill=col)
    def arc(self,x,y,rx,ry,col,w=1,start=0,end=T,count=80):
        self.path([(x+math.cos(a)*rx,y+math.sin(a)*ry) for a in
                   (start+i*(end-start)/count for i in range(count+1))],col,w)
    def span(self,x,y,rx,ry,col):
        self.poly([(x+math.cos(a)*rx,y+math.sin(a)*ry)
                   for a in (i*T/90 for i in range(90))],col)

def field_noise(rng,w,h,xstep,ystep):
    raw=rng.random((ystep,xstep), dtype=np.float32)
    return np.asarray(Image.fromarray(raw).resize((w,h),Image.Resampling.BICUBIC))

def deep_field(w,h,sx,sy,group,act):
    ink,base,glint,_,warm=PALETTES[group]
    rng=np.random.default_rng(692351+407*group+19*act)
    x=np.arange(w,dtype=np.float32)[None,:]/w
    y=np.arange(h,dtype=np.float32)[:,None]/h
    a=field_noise(rng,w,h,4+act,5+group)
    b=field_noise(rng,w,h,13+2*act,20+group*4)
    d=field_noise(rng,w,h,31,43)
    c=np.clip((.6*a+.26*b+.14*d),0,1)
    # Large features lit coherently, with multiscale turbulence that has no flat fill.
    ridge=np.exp(-((y-(.12+.6*x+.15*c))*(3+act*.35))**2)
    plume=np.exp(-(((x-sx/w)*2.65)**2+((y-sy/h)*3.2)**2))
    bow=np.sin((x*1.1 + y*.45 + b*.24)*T+act*.39)**2
    lum=.06+.27*c+.18*ridge*bow+.26*plume*(.21+.79*c)
    relief=((b*.75+d*.25)-.5)*(.47+.5*plume)
    out=np.empty((h,w,3),dtype=np.uint8)
    for k in range(3):
        val=ink[k]+(base[k]-ink[k])*lum+(glint[k]-ink[k])*relief*.16
        val+=(warm[k]-ink[k])*((a-.26).clip(0,1))*.086*ridge
        out[:,:,k]=np.clip(val,0,255).astype(np.uint8)
    return Image.fromarray(out)

def terrain(im,group,act,scale,rng):
    ink,base,edge,hot,warm=PALETTES[group]
    q=Ink(im,scale=scale)
    # The scene reads as architecture, glacier, reef or industrial horizon, not recolouring a single mesh.
    for layer in range(3):
        color=mix(ink,base,.43-.12*layer)
        offset=740+layer*76
        ridge=[]
        for i in range(-2,24):
            x=i*28
            crest=offset-(abs(x-300)/300)**1.85*(190-layer*34)
            crest+=(1 if (i-1)%5==0 else .42)*rng.randrange(-54,24)+16*math.cos(i*.74+act+layer*.8)
            ridge.append((x,crest))
        if group in (0,1,4):
            path=[ridge[0]]
            for j,(x,y) in enumerate(ridge[1:]):
                px,py=ridge[j]; dx=x-px
                path.extend([(px+dx*.69,py),(px+dx*.69,y),(x,y)])
        else:
            path=ridge
        q.poly(path+[(660,1050),(-75,1050)],(*color,246))
        q.path(path,(*mix(base,edge,.22),40+12*layer),1.0+layer*.18)
        for j,(x,y) in enumerate(ridge[1:-1]):
            if group in (0,1,4):
                gap=10 if group==4 else 6
                q.poly([(x,y+2),(x+18,y+6),(x+20,1020),(x+3,1030)],(*mix(ink,base,.11),118))
                for u in range(1,8):
                    yy=y+9+u*gap
                    if rng.random()<.54:q.path([(x+4,yy),(x+rng.uniform(6,14),yy+1)],(*edge,39+u*2),1.2)
                if (j+act+layer)%4==0:
                    q.path([(x,y+4),(x,y-rng.uniform(18,45))],(*warm,102),1)
                    q.dot(x,y-20,1.3,(*hot,139))
            else:
                q.poly([(x,y),(x+12,y+25),(x+22,1020),(x-25,1000)],(*base,110))
                if (j+layer)%2==0:
                    q.path([(x,y),(x+15,y+28),(x+25,y+52)],(*edge,53),1)
                    q.arc(x+5,y+21,13,4,(*warm,52),.7,0,math.pi)

def monument(q, shape, palette, act, rng):
    ink,base,edge,hot,warm=palette
    metal=mix(ink,base,.50)
    semi=(*base,185)
    def line(points,w=1.5,color=edge,a=176):
        q.path(points,(*color,a),w)
    def track(x,y,rx,ry,segments,color=edge,offset=0):
        for i in range(segments):
            a=offset+i*T/segments
            q.arc(x,y,rx,ry,(*color,130+i%3*31),1.8+i%3*.45,a+.08,a+T/segments*.76,28)
    if shape=="dish":
        q.poly([(-12,10),(-13,174),(-43,180),(-35,195),(24,195),(40,181),(13,171),(17,5)],(*metal,255))
        line([(-10,26),(-13,165),(-22,183),(25,183)],2.3)
        stem=[(-83,-38),(-55,18),(-10,47),(45,39),(79,2),(100,-57)]
        q.poly(stem+[(83,-68),(-77,-51)],(*mix(ink,base,.78),250))
        q.span(3,-47,112,23,(*edge,177))
        q.span(3,-50,108,19,(*ink,244))
        q.arc(3,-50,110,23,(*edge,228),2.5)
        for i in range(15):
            x=-101+i*14
            line([(x,-49),(x*.71,-25),(x*.43,-1),(x*.24+18,18)],.9,hot,118)
        for i in range(6):
            q.arc(5,-35+i*6,104-i*10,20-i*2.7,(*warm,102),.85,.13,2.95)
        for x in (-65,60):
            line([(x,-53),(x*.08,-116),(0,-127),(15,-112)],1.9,edge,202)
        line([(5,-49),(4,-126)],2,hot,198)
        q.dot(5,-121,4,(*warm,246))
        for i in range(4):
            q.arc(15,-113,36+i*11,16+i*7,(*hot,105-i*15),1.1,.2,2.66)
    elif shape=="ring":
        q.span(0,0,168,113,(*base,45))
        q.span(0,0,148,103,(*metal,238))
        q.span(0,0,116,76,(*ink,229))
        for j in range(7):
            track(0,0,121+8*j,81+5*j,3+j%3,edge if j%2==0 else warm,act*.29+j*.19)
        for i in range(12):
            a=i*T/12
            x,y=math.cos(a)*146,math.sin(a)*99
            k=InkProxy(q,x,y,a)
            k.poly([(-25,-13),(5,-24),(35,-16),(42,3),(21,15),(-27,12)],(*metal,245))
            k.path([(-26,-13),(5,-24),(35,-16),(42,3)],(*edge,167),1.5)
            k.path([(13,-12),(23,-11),(36,-6)],(*hot,221),1.8)
        q.span(3,-2,65,56,(*base,48));q.span(3,-2,38,33,(*base,100))
        q.span(3,-2,23,20,(*edge,94))
        for j in range(5):
            q.arc(3,0,81+j*8,43+j*7,(*hot,140-j*19),1.6,act*.18+j*.22,1.3+j*.31,36)
        line([(-18,-1),(8,-1),(0,-8),(20,-8)],1.6,hot,201)
    elif shape=="dock":
        for i in range(-3,4):
            x=i*31
            tip=-165+abs(i)*28+rng.randrange(-24,17)
            pts=[(x-12,160),(x-16,tip+17),(x-4,tip),(x+11,tip+4),(x+17,145)]
            q.poly(pts,(*mix(metal,base,.22+i%4*.13),238))
            line(pts[:-1],1.6,edge,139)
            line([(x-5,tip+7),(x-4,tip+44),(x-10,tip+52),(x-10,140)],1,hot,114)
            for k in range(13):
                y=tip+20+12*k
                if k%4==0:
                    q.poly([(x-13,y),(x+20,y+4),(x+20,y+9),(x-13,y+8)],(*ink,221))
                q.dot(x+k%2*4,y+1,1.2+rng.random()*.6,(*warm,166))
        for y in (-10,28,128):
            q.poly([(-123,y-22),(-60,y-8),(63,y-5),(124,y-10),(126,y+7),(-61,y+6),(-126,y-4)],(*metal,254))
            line([(-123,y-22),(-60,y-8),(63,y-5),(124,y-10)],2,edge,171)
        q.arc(5,-84,77,34,(*base,151),5,.05,math.pi)
        track(5,-84,76,33,6,warm)
    elif shape=="eclipse":
        for i in range(32,0,-1):
            t=i/32; r=128+t*46
            q.span(0,0,r,r*.75,(*mix(base,edge,.22),round(1+(1-t)**3*12)))
        q.span(0,0,128,95,(*ink,251))
        for i in range(20):
            q.arc(0,0,129+i*.65,95+i*.53,(*mix(edge,hot,(1-i/20)**3),round(61-i*2)),1.6,
                  1.55+i*.024,4.2-i*.025,74)
        for i in range(19):
            q.arc(0,8+i*.8,157+i*6,39+i*1.4,(*mix(base,edge,.67),77-i*3),1.5,
                  .24+i*.008,2.8-i*.016,75)
        for i in range(33):
            a=rng.uniform(1.7,4.2);x,y=math.cos(a)*131,math.sin(a)*99
            line([(x,y),(x+rng.uniform(-24,24),y-6-rng.random()*43)],rng.uniform(.8,2.4),warm,95)
        q.dot(-106,-55,3.8,(*hot,243))
    elif shape=="rake":
        for i in range(-3,4):
            x=i*35
            y=i*-13
            q.poly([(x-93,y+104),(x+74,y-96),(x+114,y-106),(x-48,y+112)],(*mix(metal,base,.13+i%4*.11),238))
            line([(x-93,y+104),(x+74,y-96),(x+114,y-106)],1.3,hot,137)
            for k in range(11):
                u=k/11
                lx=x-92+u*167;ly=y+103-u*201
                line([(lx,ly),(lx+32,ly+8)],.9,edge,115)
                for j in range(4):
                    q.dot(lx+j*7+4,ly+j*1.64+4,.85,(*hot,103))
        line([(-151,70),(149,99)],5,edge,174)
        line([(-135,83),(145,115)],1.6,warm,167)
    elif shape=="shards":
        count=9+act%4*3
        for i in range(count):
            angle=math.radians(-55+i*110/(count-1)+rng.uniform(-13,13))
            h=rng.uniform(70,178)
            v=InkProxy(q,(i-count/2)*12,rng.uniform(30,110),angle)
            l=rng.uniform(8,28)
            pts=[(-l*.75,9),(-l,-h*.55),(-l*.64,-h*.87),(l*.15,-h),(l*.82,-h*.79),(l,-h*.30),(l*.52,12)]
            v.poly(pts,(*mix(base,edge,.18+i/count*.35),232))
            v.poly([pts[1],pts[2],pts[3],(0,-h*.68),(-2,8),pts[0]],(*edge,109))
            v.poly([pts[3],pts[4],pts[5],pts[6],(0,-h*.68)],(*ink,153))
            v.path(pts[:5],(*hot,183),1.9)
            v.path([pts[3],(0,-h*.68),(-2,8)],(*warm,187),1.35)
            for j in range(7):
                yy=-h*.9+j*h*.123
                v.path([(-l*.49,yy+7),(l*.28,yy)],(*hot,54+j*3),.95)
    elif shape=="strata":
        for i in range(14):
            y=(i-7)*17
            k=rng.uniform(9,24)
            points=[(-192,y+46),(-151,y+30),(-80,y+31),(-38,y+k),(15,y+6),(41,y-8),(106,y-19),(176,y-43)]
            q.poly(points+[(180,y-33),(95,y-7),(0,y+19),(-42,y+k+16),(-151,y+40),(-186,y+61)],(*mix(base,ink,.23+i%4*.08),229))
            line(points,.86+i%4*.42,edge,113+i%4*17)
            for j in range(4):
                xx=rng.uniform(-143,148);yy=y-xx*.24+rng.uniform(-1,15)
                line([(xx,yy),(xx+17,yy-2),(xx+27,yy-9)],1.1,warm,77)
    elif shape=="caldera":
        for i in range(9,0,-1):
            r=41+i*14
            q.span(0,0,r,r*.77,(*mix(base,metal,.15+i*.045),188))
            track(0,0,r,r*.77,5+i%3,edge if i%2 else warm,(i%3)*.51)
        q.span(0,0,48,42,(*ink,235))
        for i in range(20):
            x=rng.uniform(-60,60);y=rng.uniform(-25,22);h=rng.uniform(16,123)
            a=cubic((x,y),(x+10,y-h/3),(x+12*math.sin(i),y-h*.8),(x+16*math.sin(i-.4),y-h),25)
            line(a,rng.uniform(.8,4.2),edge,40+i%5*21)
            for j in range(3):
                px,py=a[4+i%7+j*3];q.dot(px,py,1+j*.41,(*hot,102+j*28))
        q.arc(0,0,56,50,(*hot,177),2.1,0,math.pi)
    elif shape=="kelp":
        for i in range(13+act%3):
            x=(i-6)*19;y=140+rng.uniform(-35,34);h=rng.uniform(75,239);lean=rng.uniform(-71,74)
            a=cubic((x,y),(x-lean*.7,y-h*.39),(x+lean*1.4,y-h*.62),(x+lean,y-h),43)
            line(a,rng.uniform(1.65,4.4),edge,178)
            for j in range(12,40,4):
                px,py=a[j]
                away=(1 if (j+i)%2==0 else -1)*rng.uniform(13,39)
                stem=cubic((px,py),(px+away*.32,py-14),(px+away*.64,py-10),(px+away,py-29),18)
                line(stem,rng.uniform(1.0,2.6),warm,126)
                xx,yy=stem[-1];q.dot(xx,yy,rng.uniform(1.2,3.4),(*hot,202))
                q.span(xx,yy,7,3,(*edge,25))
    elif shape=="falls":
        for i in range(30):
            x=i*9-128
            a=cubic((x-21,-181),(x+62,-37),(x+22,33),(x-4,134),46)
            line(a,2.7+i%4*.6,edge,47+i%4*17)
            for j in range(2,44,7):
                px,py=a[j]
                q.dot(px+i%3,py,rng.uniform(.5,2.1),(*hot,67+i%4*20))
        for i in range(8):
            q.arc(18,147,44+i*12,12+i*4,(*warm,163-i*16),1.4,.15,2.9)

class InkProxy:
    """An oriented secondary landmark that preserves the world-to-raster transform."""
    def __init__(self,q,x,y,a):
        self.q=q;self.x=x;self.y=y;self.cos=math.cos(a);self.sin=math.sin(a)
    def p(self,x,y):
        return self.x+self.cos*x-self.sin*y,self.y+self.sin*x+self.cos*y
    def path(self,pts,col,w):
        self.q.path([self.p(*p) for p in pts],col,w)
    def poly(self,pts,col):
        self.q.poly([self.p(*p) for p in pts],col)

def edge_world(im,group,act,scale,x,y,rng):
    ink,base,edge,hot,warm=PALETTES[group]
    q=Ink(im,scale=scale)
    side=-1 if x>300 else 1
    far=50 if side<0 else 550
    def toward(k): return far-side*k
    if group==0:
        # Hanging station spar on the opposite edge from the featured object.
        for j in range(5):
            cy=44+j*38+act*8
            vx=toward(109-j*14)
            q.poly([(far+side*69,cy-53),(far,cy-23),(vx,cy+47),(vx,cy+63),(far,cy-2),(far+side*55,cy-30)],(*base,205-j*21))
            q.path([(far+side*69,cy-53),(far,cy-23),(vx,cy+47)],(*edge,150-j*14),2.2)
            q.path([(far,cy-16),(vx,cy+55)],(*hot,71-j*9),.94)
            q.dot(vx,cy+53,2,(*warm,174))
        for j in range(5):
            q.arc(toward(50),542,37+j*20,71+j*21,(*edge,94-j*8),1.6,math.pi*.49,math.pi*1.52)
    elif group==1:
        # Solar limb and silhouettes in the lateral edge: smoke/heat is never a hazard flashing at screen centre.
        for j in range(16,0,-1):
            t=j/16
            q.dot(far+side*55,132+act*34,96+t*74,(*mix(base,edge,.60),3+round((1-t)*10)))
        q.dot(far+side*55,132+act*34,86,(*mix(ink,base,.81),191))
        q.arc(far+side*55,132+act*34,93,93,(*warm,198),3.7)
        for j in range(8):
            yy=391+j*16
            line=cubic((far+side*60,yy-125),(far+side*32,yy-12),(toward(38),yy-11),(toward(43+9*j),yy-71),42)
            q.path(line,(*base,146-j*7),2.8)
            q.path(line[19:],(*edge,93-j*6),1.65)
            q.dot(*line[-1],1.6,(*hot,147))
    elif group==2:
        for j in range(11):
            a=rng.uniform(-.48,.46)
            yy=rng.uniform(180,760)
            v=InkProxy(q,far+side*rng.uniform(-25,40),yy,a)
            h=rng.uniform(27,96)
            pts=[(-26,85),(-30,-18),(side*-h,-74),(4,-28),(26,60)]
            v.poly(pts,(*mix(base,edge,j%4*.11),143))
            v.path(pts[1:4],(*hot,103+j%3*13),1.75)
            v.path([pts[2],(-3,12),(3,66)],(*edge,155),1.25)
    elif group==3:
        for j in range(10):
            place=far+side*rng.uniform(-80,55)
            cy=rng.uniform(413,844)
            a=cubic((place,cy+131),(place+side*43,cy+62),(place-side*49,cy+21),(place-side*rng.uniform(17,72),cy-27),43)
            q.path(a,(*edge,101+j%3*21),1.6+j%3*.65)
            for ii in range(5,37,5):
                px,py=a[ii]
                q.span(px-side*4,py+4,8+ii*.064,3,(*mix(edge,warm,j%3*.17),74+j%3*17))
                q.dot(px,py,1.8,(*hot,169))
        for j in range(4):
            q.arc(far,277+7*j,44+j*15,12+j*4,(*edge,107-j*11),2.05,.51,2.77)
    else:
        for j in range(5):
            cy=80+j*108
            arm=[(far+side*66,cy-38),(far+side*6,cy-41),(toward(89),cy+25),(toward(68),cy+68)]
            q.path(arm,(*ink,229),11)
            q.path(arm,(*edge,155-j*7),2.6)
            q.path(arm[1:-1],(*hot,111-j*10),1)
            q.dot(*arm[-1],3.1,(*warm,189))
        for j in range(6):
            q.arc(far,560,39+j*11,14+j*14,(*edge,107-j*12),1.45,.31,2.86)

def body(group,act,width,height=None,cover=False):
    height=height or width*5//3
    scale=width/600 if not cover else height/338
    ink,base,edge,hot,warm=PALETTES[group]
    name,shape,x,y,zoom,angle=CATALOG[group][act]
    if cover:
        # Keep the right half of the 16:9 panel for the landmark; reserve left for labels.
        x,y,zoom=width/scale*.80,141,zoom*.80
    rng=random.Random(40321+503*group+19*act)
    im=deep_field(width,height,x*scale,y*scale,group,act)
    q=Ink(im,scale=scale)
    real_h=height/scale
    real_w=width/scale
    for i in range(480 if not cover else 120):
        sx=rng.uniform(0,real_w);sy=rng.uniform(0,real_h)
        if i%31==0:
            s=rng.uniform(1,3)
            q.path([(sx-3*s,sy),(sx+3*s,sy)],(*edge,104),max(.4,s*.3))
            q.path([(sx,sy-2*s),(sx,sy+2*s)],(*hot,139),max(.4,s*.38))
            q.dot(sx,sy,s*.58,(*hot,213))
        else:
            strength=54 if i%3 else 107
            q.dot(sx,sy,rng.uniform(.25,1.3),(*(edge if i%3 else warm),strength))
    # Depth beams and plotted streams connect the landmark to its environment.
    for i in range(15 if cover else 28):
        x0=rng.uniform(0,real_w)
        y0=y+rng.uniform(-80,118)
        sign=1 if x>real_w/2 else -1
        curves=cubic((x0,y0),(x0+sign*48,y0-82),(x+sign*31,y+16),(x+sign*134,y+63),50)
        q.path(curves,(*mix(base,edge,.49),35+i%7*7),.50+i%4*.25)
    terrain(im,group,act,scale,rng)
    if not cover:
        edge_world(im,group,act,scale,x,y,rng)
    q=Ink(im,x*scale,y*scale,scale*zoom,angle)
    monument(q,shape,PALETTES[group],act,rng)
    # Tactical contrast reservation. The painted geometry stays unobtrusive even
    # at gameplay scale, and gains full color in the independently framed cover.
    pixels=np.array(im,dtype=np.float32)
    xx=np.arange(width,dtype=np.float32)[None,:]/width
    yy=np.arange(height,dtype=np.float32)[:,None]/height
    if cover:
        factor=.46+.53*np.clip((xx-.14)*1.48,0,1)
    else:
        focus=np.exp(-(((xx-.5)*3.2)**4+((yy-.55)*1.9)**4))
        lower=np.clip((yy-.52)*1.47,0,.49)
        factor=.81-.32*focus-.36*lower
        # True edge emphasis, no thin noisy texture inside the threat lane.
        factor+=.09*np.clip(abs(xx-.5)*3.3-.59,0,1)
    pixels*=factor[:,:,None]
    return Image.fromarray(np.uint8(np.clip(pixels,0,255)))

def polar(i,n,r):
    a=T*i/n-math.pi/2
    return math.cos(a)*r,math.sin(a)*r

def emblem(q,kind,col,r):
    # Markers use silhouette and geometry for colour-independent identification.
    ww=max(2.5,r*.13)
    if kind==0:
        q.arc(0,0,r*.42,r*.42,col,ww)
        q.dot(0,0,r*.13,col)
    elif kind==1:
        q.path([(-r*.31,r*.40),(r*.05,.01),(r*.32,r*.40)],col,ww)
        q.path([(-r*.31,-r*.04),(r*.05,-r*.43),(r*.32,-r*.04)],col,ww)
    elif kind==2:
        pts=[(-r*.36,-r*.37),(r*.36,-r*.37),(r*.43,r*.14),(0,r*.4),(-r*.43,r*.14)]
        q.path(pts+pts[:1],col,ww)
        q.path([(-r*.25,-r*.11),(r*.25,-r*.11)],col,ww)
    elif kind==3:
        for i in range(3):
            a=polar(i,3,r*.44)
            q.path([(0,0),a],col,ww)
            q.dot(*a,r*.095,col)
    elif kind==4:
        q.path([(-r*.41,0),(r*.41,0)],col,ww*1.35)
        q.path([(0,-r*.41),(0,r*.41)],col,ww*1.35)
    elif kind==5:
        q.path([(0,-r*.45),(r*.45,-r*.23),(r*.33,r*.27),(0,r*.46),(-r*.33,r*.27),(-r*.45,-r*.23),(0,-r*.45)],col,ww*.8)
        q.path([(-r*.18,r*.01),(-r*.03,r*.17),(r*.21,-r*.17)],col,ww*.76)
    elif kind==6:
        q.path([(-r*.36,r*.29),(0,-r*.44),(r*.36,r*.29),(-r*.36,r*.29)],col,ww*.85)
        q.path([(0,-r*.17),(0,r*.05)],col,ww*.8)
        q.dot(0,r*.19,ww*.48,col)
    else:
        for i in range(3):
            x,y=polar(i,3,r*.30)
            q.dot(x,y,r*.115,col)

def creature(kind,boss=False,exposed=False):
    size=320 if boss else 224
    # Supersampling is only in the generator. Runtime uses one decoded cache per material setting.
    rr=112 if boss else 110
    width=size*2
    im=Image.new("RGBA",(width,width))
    aura=Image.new("RGBA",im.size)
    s=width/255
    q=Ink(im,width/2,width/2,s)
    g=Ink(aura,width/2,width/2,s)
    rng=random.Random(1717+kind*791+int(boss)*1009)
    col=BOSS_COLORS[kind] if boss else ENEMY_COLORS[kind]
    shade=mix((16,18,37),col,.29)
    dark=mix((7,13,34),col,.105)
    pale=mix(col,(255,255,255),.56)
    outer=rr-(6 if boss and exposed else 3)
    arms=([4,8,7,6,6,5,7,8] if boss else [8,3,6,3,4,6,9,6,7])[kind]
    phase=.18 if boss and exposed else .0
    # Silhouettes are different, especially heavy, fast and explosive threats.
    for j in range(arms):
       a=math.pi*2*j/arms-math.pi/2+phase
       k=InkProxy(q,0,0,a)
       armor=(kind+j)%3
       offset=(4+rng.random()*8) if boss else (j%2)*8
       if boss or kind in (2,5):
           pts=[(rr*.40,-22),(outer*.77,-30),(outer-offset,-17),(outer+3-offset,-6),
                (outer-offset,15),(outer*.77,29),(rr*.40,23)]
       elif kind in (1,3,6):
           pts=[(rr*.40,-22),(outer*.75,-25),(outer+3-offset,-5),
                (outer*.77,8),(rr*.58,26)]
       else:
           pts=[(rr*.40,-10),(outer*.70,-21),(outer*.85,-17),(outer-offset,-9),
                (outer+2-offset,6),(outer*.82,19),(outer*.70,18),(rr*.40,11)]
       # Do not let transparent pixels carry noisy chroma; minified silhouettes stay crisp.
       k.poly(pts,(*dark,255))
       k.poly([(u*.93+4,v*.84) for u,v in pts],(*(shade if armor else col),255))
       k.poly([(rr*.46,-12),(outer*.75,-15),(outer*.94-offset,-8),
               (outer*.70,-3),(rr*.51,7)],(*mix(col,pale,.28),255))
       k.path(pts[1:4],(*pale,255),1.9)
       k.path([(outer*.71,12),(outer*.72,19),(outer*.85-offset,16)],(*col,246),2.3)
       for kk in range(3):
           k.path([(outer*.72+kk*3,-12),(outer*.72+kk*3,-7)],(*hot_color(col),240),1.15)
    core=61 if boss else (59 if kind in (2,5) else 55)
    for i in range(8,0,-1):
        g.span(0,0,core+i*4,core+i*4,(*col,8+i))
    if boss and exposed:
       col=mix(col,(255,255,211),.30)
       pale=mix(col,(255,255,255),.80)
    q.dot(0,0,core+5,(*dark,255))
    q.dot(0,0,core+1,(*shade,255))
    q.dot(0,0,core-4,(*col,255))
    q.dot(0,0,core-13,(*dark,255))
    q.arc(1,-1,core-8,core-8,(*pale,255),2,3.8,5.75)
    for i in range(8):
        t=i/8*T+.11
        q.arc(0,0,core-8,core-8,(*col,255),2.3,t,t+.38,11)
        x,y=polar(i,8,core-21)
        q.dot(x,y,2.1 if i%2==0 else 1.2,(*col,255))
    q.dot(0,0,core-20,(*mix(dark,shade,.53),255))
    if boss and exposed:
        for i in range(6):
            q.arc(0,0,core-20+i*4,core-20+i*4,(*hot_color(col),221-i*28),2,
                  i*.44,i*.44+1.23,31)
    emblem(q,kind,(*pale,255),core-12)
    im=Image.alpha_composite(aura.filter(ImageFilter.GaussianBlur(s*9.1)),im)
    return im.resize((size,size),Image.Resampling.LANCZOS)

def hot_color(col):
    return mix(col,(255,252,238),.66)

def record(img,path,meta,kind):
    # Lossless preserves gradients and crisp edge detail; no extra unreferenced
    # source duplicates, artificial payloads, or metadata padding are shipped.
    img.save(path,format="WEBP",lossless=True,method=2)
    return {"file":path.name,"kind":kind,"width":img.width,"height":img.height,"bytes":path.stat().st_size,**meta}

def render_one(args):
    sector,act,width=args
    name=CATALOG[sector][act][0]
    im=body(sector,act,width)
    part=record(im,OUT/f"sky-{sector}-{act}.webp",{"sector":sector,"act":act,"name":name},"arena")
    return part

def catalogue_preview(path,width):
    tj=5
    dh=round(width*5/3)
    sheet=Image.new("RGB",(5*(width+6)+6,5*(dh+31)+6),(10,15,28))
    d=ImageDraw.Draw(sheet)
    for sector in range(5):
        for act in range(tj):
            x=6+act*(width+6);y=6+sector*(dh+31)
            p=OUT/f"sky-{sector}-{act}.webp"
            if p.exists():
                with Image.open(p) as original:
                    draft=original.resize((width,dh),Image.Resampling.LANCZOS)
            else:
                draft=body(sector,act,600).resize((width,dh),Image.Resampling.LANCZOS)
            sheet.paste(draft,(x,y))
            d.text((x+3,y+dh+5),CATALOG[sector][act][0],fill=PALETTES[sector][3])
    sheet.save(path)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--width",type=int,default=2720,help="Portrait art source width. Runtime decodes at half width.")
    parser.add_argument("--jobs",type=int,default=3)
    parser.add_argument("--preview",type=Path,help="Write the contact sheet only")
    opt=parser.parse_args()
    if opt.preview:
        catalogue_preview(opt.preview,170)
        return
    OUT.mkdir(parents=True,exist_ok=True)
    pack=[]
    with concurrent.futures.ProcessPoolExecutor(max_workers=opt.jobs) as pool:
        for x in pool.map(render_one,[(i,j,opt.width) for i in range(5) for j in range(5)]):
            print(x["file"],x["bytes"],flush=True)
            pack.append(x)
    for i in range(5):
        cover=body(i,4,448,252,cover=True)
        pack.append(record(cover,OUT/f"cover-{i}.webp",{"sector":i},"cover"))
    for i,n in enumerate(TAGS):
        if n is not None:
            pack.append(record(creature(i),OUT/f"enemy-{i}.webp",{"name":n},"enemy"))
    for i,n in enumerate(BOSS):
        for phase in range(2):
            boss=creature(i,True,phase!=0)
            pack.append(record(boss,OUT/f"boss-{i}-{phase}.webp",{"name":n,"phase":phase},"boss"))
    (OUT/"manifest.json").write_text(json.dumps({
        "schema":1,"license":"original Better Game asset, under repository terms",
        "generator":"scripts/make_virus_archive_art.py", "files":pack,
        "assetBytes":sum(x["bytes"] for x in pack)
    },indent=2)+"\n",encoding="utf-8")
    print("Logical art bytes",sum(x["bytes"] for x in pack))

if __name__=="__main__":
    main()
