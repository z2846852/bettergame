"""Render original optional Virus Archive briefing clips using the shipped art.
Needs Pillow and ffmpeg with libx264. No network, sound tracks, or external imagery.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import argparse
import concurrent.futures
import json
import math
import random
import subprocess
from make_virus_archive_art import OUT, PALETTES, BOSS_COLORS, CATALOG

W,H,FPS=1080,1800,24
DIR=OUT/"briefings"
SECTOR_NAMES=("STARFALL RELAY","HELIO FOUNDRY","PRISM RIFT","VERDANT ABYSS","EVENTIDE ENGINE")
BOSS_NAMES=("LANCER","BASTION","SWARM","CHIMERA","PLAGUE","MASS","REGROWTH","MIRROR")
BOSS_CUES=("LOCK-ON LANE","ARMOUR REFORGE","MINION GATES","FOUR-WAY FAN","EXPANDING RING",
          "PULL FIELD","REGEN WINDOW","CROSS PATTERN")
SAFE=(128,253,218); HIT=(255,113,139); WHITE=(230,249,255)
TOP=211; BOTTOM=1510
T=math.tau

def clamp(x): return max(0,min(1,x))
def ease(x):
    x=clamp(x);return x*x*(3-2*x)
def lerp(a,b,t):return a+(b-a)*t
def blend(a,b,t):return tuple(round(lerp(x,y,t)) for x,y in zip(a,b))
def point(x,y,a,r):return (x+r*math.cos(a),y+r*math.sin(a))
def ball(d,p,r,c):d.ellipse((p[0]-r,p[1]-r,p[0]+r,p[1]+r),fill=c)
def poly(d,pts,color,w=2):d.line(pts,fill=color,width=w,joint="curve")
def ellipse(d,x,y,rx,ry,c,w=2):d.ellipse((x-rx,y-ry,x+rx,y+ry),outline=c,width=w)
def arc(d,x,y,rx,ry,c,start,end,w=2):
    d.arc((x-rx,y-ry,x+rx,y+ry),start,end,fill=c,width=w)
def arrow(d,a,b,color,w=8):
    poly(d,[a,b],color,w)
    an=math.atan2(b[1]-a[1],b[0]-a[0])
    d.polygon([b,point(*b,an+2.55,w*3.1),point(*b,an-2.55,w*3.1)],fill=color)
def dash(d,a,b,color,w=4,n=20):
    for i in range(0,n,2):
        poly(d,[(lerp(a[0],b[0],i/n),lerp(a[1],b[1],i/n)),
                (lerp(a[0],b[0],(i+1)/n),lerp(a[1],b[1],(i+1)/n))],color,w)
def sprite(im,asset,p,s):
    if s<1:return
    frame=asset.resize((int(s),int(s)),Image.Resampling.BICUBIC)
    im.paste(frame,(int(p[0]-s/2),int(p[1]-s/2)),frame)

def read_asset(path,w,h):
    with Image.open(path) as src:
        src.load()
        return src.resize((w,h),Image.Resampling.BICUBIC)

def letter(d,p,txt,font,fontfill):
    if font is None:return
    d.text(p,txt,font=font,fill=fontfill)

def chassis(d,p,color,size=39):
    x,y=p
    d.polygon([(x,y-size),(x+size*.39,y-size*.17),(x+size*.92,y+size*.55),(x+size*.43,y+size*.48),
               (x,y+size*.19),(x-size*.44,y+size*.48),(x-size*.92,y+size*.58),(x-size*.41,y-size*.17)],
              fill=(10,30,51),outline=color,width=max(2,round(size*.12)))
    poly(d,[(x,y-size*.48),(x,y+size*.19)],WHITE,max(1,round(size*.095)))

def coordinate_grid(d,color):
    for x in range(130,W-129,135):
        poly(d,[(x,TOP+59),(x,BOTTOM-22)],(*color,34),1)
    for y in range(TOP+126,BOTTOM-28,148):
        poly(d,[(92,y),(W-92,y)],(*color,31),1)
        poly(d,[(79,y),(95,y)],(*color,127),2)
        poly(d,[(W-95,y),(W-79,y)],(*color,127),2)
        for x in (136,270,405,540,675,810,944):
            ball(d,(x,y),3,(*color,90))
    for x,dx in ((55,1),(1025,-1)):
        for y,dy in ((TOP+39,1),(BOTTOM-11,-1)):
            poly(d,[(x+28*dx,y),(x,y),(x,y+28*dy)],(*color,185),3)

def overlay(im,idx,is_boss,t,duration,color,fonts):
    d=ImageDraw.Draw(im,"RGBA")
    d.rectangle((0,0,W,TOP),fill=(6,12,25,244))
    d.rectangle((0,BOTTOM,W,H),fill=(6,12,25,246))
    poly(d,[(53,TOP-1),(W-53,TOP-1)],(*color,139),2)
    poly(d,[(53,BOTTOM),(W-53,BOTTOM)],(*color,128),2)
    sc=round(t/duration*(W-106))
    poly(d,[(53,H-43),(W-53,H-43)],(*color,69),3)
    poly(d,[(53,H-43),(53+sc,H-43)],(*color,249),5)
    heading=BOSS_NAMES[idx] if is_boss else SECTOR_NAMES[idx]
    planet_no=f"{idx+1:02d}"
    letter(d,(54,40),f"CONTAINMENT / {'TACTICS' if is_boss else 'SECTOR'} {planet_no}",fonts[0],(*color,245))
    letter(d,(50,92),heading,fonts[1],(*WHITE,252))
    d.rounded_rectangle((W-231,34,W-54,89),radius=10,fill=(*color,23),outline=(*color,169),width=2)
    ball(d,(W-206,61),5,(*color,239))
    letter(d,(W-191,45),"OFFLINE",fonts[0],(*color,245))
    if is_boss:
        code=BOSS_CUES[idx]
        cue=0 if t<2.1 else 1 if t<4.2 else 2 if t<8.4 else 3
        labels=("IDENTIFY","TELEGRAPH","RESPONSE","PHASE SHIFT")
        letter(d,(54,BOTTOM+42),code,fonts[1],(*WHITE,250))
        letter(d,(56,BOTTOM+126),f"{cue+1:02d} / {labels[cue]}",fonts[0],(*(color if cue<2 else SAFE),245))
        for k in range(4):
            q=728+k*64
            d.rounded_rectangle((q,BOTTOM+124,q+44,BOTTOM+154),radius=7,outline=(*color,134),width=2,
                                fill=(*(SAFE if k==cue else color),230 if k==cue else 24))
    else:
        phase=min(4,int(t/duration*5))
        letter(d,(53,BOTTOM+40),CATALOG[idx][phase][0].replace("-", " ").upper(),fonts[1],(*WHITE,250))
        letter(d,(55,BOTTOM+126),f"CHAPTER {planet_no} / SITE {phase+1:02d}",fonts[0],(*color,245))
        for k in range(5):
            q=692+k*58
            d.rounded_rectangle((q,BOTTOM+126,q+43,BOTTOM+153),radius=6,outline=(*color,135),width=2,
                                fill=(*color,227 if k==phase else 23))
    return d

def filepath(n):
    return OUT/n

def fonts():
    try:return (ImageFont.truetype("DejaVuSansMono.ttf",27),ImageFont.truetype("DejaVuSans-Bold.ttf",54))
    except OSError:
        return (ImageFont.load_default(size=26), ImageFont.load_default(size=54))

def motion_bg(bgs,i,p,mx,my,zoom):
    a=bgs[i]
    tw,th=a.size
    cropw=W/zoom; croph=H/zoom
    x=(tw-cropw)/2+mx; y=(th-croph)/2+my
    return a.transform((W,H),Image.Transform.EXTENT,(x,y,x+cropw,y+croph),resample=Image.Resampling.BILINEAR)

def starfall(rng,d,marks,t,color,idx):
    # The same dust particles drift coherently; individual frames are not random noise.
    for i,(x,y,z,sz) in enumerate(marks):
        qx=(x+x*.020*math.sin(t*.53)+(t*z*(3+idx)))%W
        qy=(y+t*z*(13-idx*1.6))%(BOTTOM-TOP)+TOP
        flicker=.76+.24*math.sin(t*(.7+z*.13)+i*.109)
        alpha=round((30+35*z)*flicker)
        ball(d,(qx,qy),sz,(*color,alpha))
        if i%20==0:poly(d,[(qx-1,qy-5*z),(qx+8*z,qy+3*z)],(*WHITE,alpha),max(1,round(z)))
    for i in range(4):
        r=((t*.19+i*.25)%1)
        if r>.34:continue
        x=1110-r*(1600-idx*57);y=257+i*227+r*(276+idx*24)
        poly(d,[(x,y),(x+70+r*91,y-14-r*21)],(*color,round(88*(1-r/.34))),3)

def sector_frame(sector,t,duration,bgs,marks,face):
    period=duration/5
    i=min(4,int(t/period)); u=(t-i*period)/period
    palette=PALETTES[sector]
    col,alt=palette[2],palette[4]
    shift=(-1)**i
    cam=ease(u)
    bg=motion_bg(bgs,i,u,shift*(11+29*cam),-23+55*cam,1.10+.035*math.cos(u*T))
    if u>.78 and i<4:
        successor=motion_bg(bgs,i+1,0,-shift*11,-23,1.14)
        bg=Image.blend(bg,successor,ease((u-.78)/.22))
    # Lift the archival illustration compared to the combat backdrop. All
    # dynamic overlays are outside actual gameplay and have no collision.
    bg=bg.point([round((v/255)**.77*255) for v in range(256)]*3)
    d=ImageDraw.Draw(bg,"RGBA")
    starfall(None,d,marks,t,col,sector)
    x=535-math.sin(t*.69+i*.42)*258
    y=1265-68*math.cos(t*.82)
    s=76+10*math.sin(t*.76)
    route=[(x+math.sin(j*.14+t*.9)*j*.53,y+j*3) for j in range(99,-1,-1)]
    for j in range(len(route)-1):
        frac=j/(len(route)-1)
        poly(d,route[j:j+2],(*alt,int(frac**2*125)),max(1,int(2+frac*frac*9)))
        poly(d,route[j:j+2],(*WHITE,int(frac**2*182)),max(1,int(1+frac*4)))
    chassis(d,(x,y),col,s*.52)
    # Each chapter tour shows distinct equipment: orbital scanner, hot plasma,
    # refraction paths, plankton ribbons, or rings with expansion wave.
    zx=690 if i%2==0 else 389
    zy=692-30*math.sin(t*.6)
    if sector==0:
        for j in range(4):
            rr=165+j*25+36*math.sin(t*1.3+j*.13)
            st=t*55+j*31
            arc(d,zx,zy,rr,rr*.63,(*col,150-j*22),st,st+114,3)
            arc(d,zx,zy,rr,rr*.63,(*col,92-j*14),st+168,st+229,2)
        arrow(d,(x,y-54),(lerp(x,zx,.49),lerp(y,zy,.53)),(*col,118),3)
    elif sector==1:
        for j in range(9):
            zz=(t*.39+j*.12)%1
            by=zy+237-zz*498
            bx=zx+140*math.sin(j*.66+t*.71)+zz*31
            poly(d,[(bx,by),(bx-63*zz,by+72)],(*alt,round(191*math.sin(zz*math.pi))),3+j%3)
        ellipse(d,zx,zy,156,76,(*col,109),5)
    elif sector==2:
        for j in range(11):
            n=(j-5)
            bend=(zx+n*14,zy+80*math.sin(t*.94+n*.16))
            poly(d,[(zx-375,zy-155+n*14),bend,(zx+348,zy-56+n*27)],(*blend(col,alt,j/10),154-j%3*25),3)
            ball(d,bend,5+j%3,(*WHITE,167))
    elif sector==3:
        for j in range(8):
            off=t*.79+j*.63
            pts=[(zx+33*j+57*math.sin(off+k*.18)-128,zy-156+k*8) for k in range(52)]
            poly(d,pts,(*col,82+j%4*21),3+j%3)
            k=round(((t*.40+j*.111)%1)*51)
            ball(d,pts[k],8,(*alt,179))
    else:
        for j in range(7):
            q=(t*.43+j/7)%1
            rr=80+350*q
            arc(d,zx,zy,rr,rr*.52,(*alt,round(210*(1-q))), (t*53+j*49)%360, (t*53+j*49)%360+190,3)
    overlay(bg,sector,False,t,duration,col,face)
    return bg

def boss_frame(kind,t,duration,bgdata,marks,face,enemies):
    zone=kind%5
    color=BOSS_COLORS[kind]
    bg=motion_bg(bgdata,0,0,15*math.sin(t*.7),-15,1.215)
    grid=ImageDraw.Draw(bg,"RGBA")
    starfall(None,grid,marks,t,color,zone)
    coordinate_grid(grid,color)
    boss=(540+12*math.sin(t*.89),560+19*math.cos(t*.63))
    start=(540,1305)
    aim=(541,1347)
    safe=[(222,1280),(542,1295),(688,1272),(742,1290),(877,1300),(846,1050),(548,1295),(280,1251)][kind]
    # The clip is deliberately slowed into observation, warning, response, then
    # a second half-health view. It is not a precise in-game timing claim.
    at=4.18
    warning=ease((t-2.14)/2.04)
    action=clamp((t-at)/3.12)
    rec=ease((t-8.47)/1.60)
    effect=clamp((duration-t)/1.9)
    ready=ease((t-.05)/1.05)
    progress=ease((t-3.18)/1.35)
    ship=(lerp(start[0],safe[0],progress),lerp(start[1],safe[1],progress))
    if kind==1:
        hp=(1-.29*ease((t-4.9)/2.25))*.76
    elif kind==6:
        hp=.62+.17*ease((t-4.1)/.9)-.45*ease((t-5.8)/2)
    else:
        hp=.76-.21*action
    shp=(lerp(boss[0],aim[0],action),lerp(boss[1],aim[1],action)) if kind==0 else boss
    if rec>0:
        shp=(lerp(shp[0],540,rec),lerp(shp[1],555,rec))
        hp=lerp(hp,.43,rec)
    if t<at and warning>.01:
        r=114+102*(1-warning)
        ellipse(grid,*boss,r,r,(*color,111+round(warning*90)),5)
        for rr in (r+8,r-12):
            arc(grid,*boss,rr,rr,(*color,154),t*84,180+t*84,3)
    if kind==0 and warning>.01:
        radius=48+round(10*warning)
        if t<at+.86:
            grid.polygon([(boss[0]-radius,boss[1]),(boss[0]+radius,boss[1]),(aim[0]+radius,aim[1]),(aim[0]-radius,aim[1])],
                         fill=(*HIT,round(55*warning)))
            dash(grid,(boss[0],boss[1]+106),aim,(*HIT,226),7)
            for i in range(5):
                p=point(*aim,i*T/5,36)
                ball(grid,p,4,(*HIT,175))
        if .01<action<1:
            for j in range(9):
                f=max(0,action-j*.024);x=lerp(boss[0],aim[0],f);y=lerp(boss[1],aim[1],f)
                ellipse(grid,x,y,43+j*7,33+j*7,(*color,182-j*17),4)
    elif kind==1 and warning>.01:
        shell=ease((t-at)/.48)*(1-ease((t-6.12)/.76)) if t>=at else warning*.49
        for j in range(6):
            a=math.degrees(j*T/6+t*.39)
            arc(grid,*boss,147+j%2*13,147+j%2*13,(*color,round(220*shell)),a,a+39,6)
            arc(grid,*boss,171,171,(*WHITE,round(131*shell)),a+10,a+19,3)
        if 6.05<t<7.8:
            for j in range(9):
                a=j*T/9
                p=point(*boss,a,138+160*ease((t-6.05)/1.75))
                poly(grid,[p,point(*p,a+.92,24),point(*p,a+1.91,17)],(*color,round(179*max(0,1-(t-6.05)/1.75))),5)
    elif kind==2 and warning>.01:
        for j in range(2 if t<8.5 else 3):
            nest=(boss[0]+(j-.5)*217,boss[1]+180+j*12)
            q=clamp((t-at-j*.20)/2.95)
            for r in (45,62):
                ellipse(grid,*nest,r,r*.75,(*color,round(170*min(warning,max(0,1-q)))),5)
            if q>0:
                target=(nest[0]+(j-.55)*q*309,nest[1]+390*q)
                sprite(bg,enemies[2],target,111*.94 if j==0 else 89)
                dash(grid,nest,target,(*color,140),4)
    elif kind in (3,7) and warning>.01:
        # Four rays in the live model; aim origin is visible even on a narrow phone.
        count=4
        for j in range(2 if kind==7 and t>=at else 0):
            p=(boss[0]+(-1 if j==0 else 1)*lerp(97,270,action),boss[1]+164+232*action)
            sprite(bg,enemies[2],p,90)
        for j in range(count):
            angle=math.pi/2+(j-1.5)*.40 if kind==3 else j*T/4+.45
            projected=point(*boss,angle,465)
            if t<at:
                dash(grid,boss,projected,(*HIT,round(171*warning)),5)
            else:
                q=point(*boss,angle,112+950*action)
                for k in range(9):
                    p=point(*q,angle+math.pi,k*12)
                    if TOP+30<p[1]<BOTTOM-20:
                        ball(grid,p,max(2,15-k),(*blend(color,WHITE,1-k/9),238-k*18))
    elif kind==4 and warning>.01:
        radius=140 if t<at else 130+365*action
        alpha=round(135*effect*warning)
        grid.ellipse((boss[0]-radius,boss[1]-radius,boss[0]+radius,boss[1]+radius),fill=(*color,26),outline=(*HIT,alpha),width=10)
        for j in range(5):
            rr=radius+14*j
            arc(grid,*boss,rr,rr,(*color,max(0,alpha-j*15)),round(t*53+j*19),round(t*53+j*19+98),3)
    elif kind==5 and warning>.01:
        for j in range(10):
            a=j*T/10+t*.61
            dist=465-81*warning
            end=point(*boss,a,153); begin=point(*boss,a,dist)
            bend=point(*boss,a+.24,230)
            poly(grid,[begin,bend,end],(*color,round(164*effect)),6)
            arrow(grid,bend,end,(*color,round(130*effect)),4)
        ellipse(grid,*boss,157,157,(*HIT,176),7)
        if t>=at:
            for j in range(7):
                a=j*T/7
                p=point(*boss,a,420*(1-action)+129*action)
                ball(grid,p,10-j%3,(*color,round(207*effect)))
    elif kind==6 and warning>.01:
        for j in range(6):
            a=j*T/6
            q=(t*.47+j*.21)%1
            r=114+190*(1-q)
            x,y=point(*boss,a,r)
            blend_color=blend(color,SAFE,.3)
            poly(grid,[(x-10,y),(x+10,y)],(*blend_color,round(225*q)),5)
            poly(grid,[(x,y-10),(x,y+10)],(*blend_color,round(225*q)),5)
        ellipse(grid,*boss,132,132,(*color,190),7)
    if warning>.10:
        if math.hypot(safe[0]-start[0],safe[1]-start[1])>42:
            dash(grid,start,safe,(*SAFE,184),5,n=14)
            arrow(grid,(lerp(start[0],safe[0],.57),lerp(start[1],safe[1],.57)),safe,(*SAFE,221),7)
            ellipse(grid,*safe,54,54,(*SAFE,163),3)
        else:
            dash(grid,(ship[0],ship[1]-44),(boss[0],boss[1]+107),(*SAFE,162),4)
    if t>=at and kind in (1,2,6):
        for j in range(7):
            q=(action*4+j*.17)%1.
            x=lerp(ship[0],boss[0],q);y=lerp(ship[1]-42,boss[1]+101,q)
            poly(grid,[(x,y),(x,y+37)],(*SAFE,194),5)
    sprite(bg,enemies[1 if rec>.44 else 0],shp,246*ready)
    grid=ImageDraw.Draw(bg,"RGBA")
    grid.rounded_rectangle((shp[0]-108,shp[1]-150,shp[0]+108,shp[1]-134),radius=8,fill=(8,28,44,235),
                           outline=(*color,142),width=2)
    grid.rounded_rectangle((shp[0]-104,shp[1]-146,shp[0]-104+208*hp,shp[1]-138),radius=4,fill=(*color,246))
    chassis(grid,ship,SAFE,48)
    poly(grid,[(ship[0],ship[1]+32),(ship[0],ship[1]+60+11*math.sin(t*7))],(*color,196),9)
    if .05<rec and t<duration-.25:
        arc(grid,*shp,138+rec*32,138+rec*32,(*color,round(217*effect)),31+round(t*44),252+round(t*44),6)
    overlay(bg,kind,True,t,duration,color,face)
    return bg

def render(spec):
    what,idx,seconds,quality=spec
    zone=idx if what=="sector" else idx%5
    bg=[read_asset(filepath(f"sky-{zone}-{i}.webp"),1240,2066) for i in
        (range(5) if what=="sector" else ((idx+2)%5,))]
    units=[read_asset(filepath(f"boss-{idx}-{phase}.webp"),320,320).convert("RGBA") for phase in (0,1)] if what=="boss" else None
    if units is not None:
        units.append(read_asset(filepath("enemy-0.webp"),224,224).convert("RGBA"))
    rng=random.Random(236504+91*idx+int(what=="boss")*947)
    marks=[(rng.uniform(0,W),rng.uniform(0,BOTTOM-TOP),rng.uniform(.4,2.1),rng.uniform(1,3.8)) for i in range(158)]
    face=fonts()
    name=f"{what}-{idx}.mp4"
    out=DIR/name
    # CRF is intentionally quality based. Do not force file size with filler or noise.
    cmd=["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","pipe:0","-an",
         "-c:v","libx264","-preset","veryfast","-crf",str(quality),"-profile:v","main","-level:v","4.1",
         "-pix_fmt","yuv420p","-threads","3","-metadata","title="+name,"-movflags","+faststart",str(out)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as runner:
        for i in range(seconds*FPS):
            t=i/FPS
            im=sector_frame(idx,t,seconds,bg,marks,face) if what=="sector" else boss_frame(idx,t,seconds,bg,marks,face,units)
            runner.stdin.write(im.tobytes())
        runner.stdin.close()
        if runner.wait(): raise RuntimeError(f"ffmpeg failed for {name}")
    return {"file":name,"kind":what,"index":idx,"seconds":seconds,"width":W,"height":H,
            "fps":FPS,"codec":"H.264 / yuv420p, no audio","bytes":out.stat().st_size}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jobs",type=int,default=3)
    parser.add_argument("--quality",type=int,default=17,help="Quality target for detailed tactical overlays")
    parser.add_argument("--frame",type=Path,help="Write preview frames only")
    opt=parser.parse_args()
    if opt.frame:
        bgs=[read_asset(filepath(f"sky-2-{i}.webp"),1240,2066) for i in range(5)]
        test=sector_frame(2,5.0,13,bgs,[],fonts())
        test.save(opt.frame)
        return
    DIR.mkdir(exist_ok=True,parents=True)
    spec=[("sector",i,15,opt.quality) for i in range(5)]+[("boss",i,12,opt.quality) for i in range(8)]
    files=[]
    with concurrent.futures.ProcessPoolExecutor(max_workers=opt.jobs) as pool:
        for x in pool.map(render,spec):
            files.append(x);print(x["file"],x["bytes"],flush=True)
    (DIR/"manifest.json").write_text(json.dumps({"schema":1,"files":files,
        "assetBytes":sum(x["bytes"] for x in files),"generator":"scripts/make_virus_archive_briefings.py"},indent=2)+"\n","utf-8")
    print("Briefing bytes",sum(x["bytes"] for x in files),flush=True)
if __name__=="__main__":
    main()
