"""Generate original reusable Virus actor atlas WebPs with signed-distance art.

Each 4x3 sheet is a cyclic, 12-frame action (not slides, duplicate frames, or
a cinematic); frames are downsampled locally through Android BitmapFactory.
Run with Python 3, numpy and Pillow:
    python scripts/make_virus_reuse_actors.py
"""
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from math import cos, sin, tau
from pathlib import Path
import argparse
import hashlib
import json

import numpy as np
from PIL import Image

COLUMNS, ROWS = 4, 3
FRAMES = COLUMNS * ROWS
TARGET = Path(__file__).resolve().parents[1] / "app/src/main/assets/virus/reuse/actors"
PALETTE = [
    (84, 232, 153), (78, 223, 251), (236, 155, 74), (177, 115, 249),
    (100, 255, 202), (119, 164, 255), (253, 115, 72), (223, 131, 167),
    (255, 106, 202),
]
BOSS = [
    (242, 120, 115), (255, 176, 76), (93, 229, 253), (234, 134, 250),
    (129, 244, 79), (123, 123, 252), (97, 245, 180), (122, 205, 255),
]
SHIPS = [(52, 227, 247), (255, 111, 84), (117, 244, 145), (252, 177, 87)]
ENEMIES = (0, 1, 2, 3, 4, 5, 6, 8)
ARC = (
    "spore", "razor", "fortress", "cleaver", "medic",
    "bulwark", "mine", "boss", "carrier",
)
BOSS_ARC = ("ram", "jaws", "hive", "fission", "plague", "gravity", "regen", "mirror")
SHIP_ARC = ("aurora", "ember", "nova", "ares")


def clamp(x):
    return np.clip(x, 0, 1)


@lru_cache(maxsize=3)
def grid(size):
    q = np.linspace(-1, 1, size, dtype=np.float32)
    return np.meshgrid(q, q, sparse=False)


def dist(x, y, a=0, b=0, rx=1, ry=None):
    if ry is None:
        ry = rx
    return (np.hypot((x-a)/rx, (y-b)/ry)-1)*min(rx, ry)


def capsule(x, y, a, b, q, z, width):
    vx, vy = q-a, z-b
    t = clamp(((x-a)*vx+(y-b)*vy)/max(vx*vx+vy*vy, .000001))
    return np.hypot(x-a-vx*t, y-b-vy*t)-width


def ring(radius, center, width):
    return np.abs(radius-center)-width


def poly(x, y, points):
    """Signed distance of a simple authored planar contour."""
    inside = np.zeros(x.shape, dtype=np.bool_)
    best = np.full(x.shape, 4, np.float32)
    px, py = points[-1]
    for qx, qy in points:
        dx, dy = qx-px, qy-py
        t = clamp(((x-px)*dx+(y-py)*dy)/max(.000001, dx*dx+dy*dy))
        best = np.minimum(best, (x-px-t*dx)**2+(y-py-t*dy)**2)
        if abs(dy) > .000001:
            inside ^= ((py > y) != (qy > y)) & (x < (y-py)*dx/dy+px)
        px, py = qx, qy
    return np.where(inside, -np.sqrt(best), np.sqrt(best))


def minimum(*ds):
    value = ds[0]
    for d in ds[1:]:
        value = np.minimum(value, d)
    return value


def star(theta, teeth, outer, inner, wobble=0):
    return inner+(outer-inner)*(.5+.5*np.cos(teeth*theta+wobble))**1.05


def hexagon(x, y, width, angle=0):
    return np.maximum.reduce([
        np.abs(x*cos(a+angle)+y*sin(a+angle)) for a in (0,tau/6,tau/3)
    ])-width


def pods(x, y, count, distance, rx, ry, swivel=0, inward=0.0):
    pieces = []
    for i in range(count):
        a = i*tau/count+swivel
        # Rotate each ellipse radially, then give alternating ribs their own profile.
        u,v = x*cos(a)+y*sin(a), -x*sin(a)+y*cos(a)
        pieces.append(dist(u,v,distance+inward*(i % 2),0,rx,ry))
    return minimum(*pieces)


def jets(x, y, a, b, spread, length):
    return minimum(capsule(x,y,a,b,a-.06,b+length,spread),
                   capsule(x,y,-a,b,-a+.06,b+length,spread))


def lighten(rgb, factor):
    return tuple(round(c+(255-c)*factor) for c in rgb)


class Surface:
    def __init__(self, size):
        self.size = size
        self.x, self.y = grid(size)
        self.r = np.hypot(self.x, self.y)
        self.theta = np.arctan2(self.y, self.x)
        self.rgba = np.zeros((size, size, 4), dtype=np.float32)

    def composite(self, color, alpha):
        alpha = clamp(alpha)
        self.rgba[:, :, :3] *= (1-alpha)[:, :, None]
        if isinstance(color, tuple):
            for ch, col in enumerate(color):
                self.rgba[:,:,ch] += alpha*col
        else:
            self.rgba[:, :, :3] += color*alpha[:,:,None]
        self.rgba[:, :, 3] = 1-(1-self.rgba[:, :, 3])*(1-alpha)

    def light(self, edge, rgb, power=.9, halo=.022, intensity=.94):
        opacity = np.where(edge<0, intensity, intensity*np.exp(-np.maximum(0,edge)/halo)*.73)
        mask = clamp(1-edge*self.size*.38)
        self.composite(rgb, opacity*(power+(1-power)*mask))
        self.composite(lighten(rgb,.76), mask*min(1,power)*.88)

    def body(self, edge, rgb, style, frame, phase, accents=True):
        x,y,r,t = self.x,self.y,self.r,self.theta
        angle = frame*tau/FRAMES
        warp = np.sin(x*(9+style%4)+y*16+np.sin(t*5)*.8)
        wave = np.sin(y*22+6*warp+x*(14+style%5))
        broad = .48+.26*np.sin(x*11-y*8+wave*1.1 + (0.20*cos(angle)*x+0.20*sin(angle)*y))
        # Hand-defined field materials: opal ridges, ceramic cell grids, brushed
        # plates, or metallic radial facets. No salt-and-pepper byte padding.
        if style % 4 == 0:
            vein=np.maximum(.0,np.cos(38*r+3*wave+4*np.sin(t*5)))**13
            grain=.5+.5*np.sin(y*58+4*warp)*np.cos(x*63+4*wave)
        elif style % 4 == 1:
            vein=np.maximum(.0,np.cos(11*t+38*r+2*wave))**13
            grain=.5+.5*np.sin((x+y)*85+wave*3)
        elif style % 4 == 2:
            vein=np.maximum(.0,np.cos((x-y)*35+3*np.cos(r*18)))**17
            grain=.5+.5*np.cos(t*18)*np.sin(r*110)
        else:
            vein=np.maximum(.0,np.sin(48*x+wave*3)*np.cos(50*y+warp*3))**14
            grain=.5+.5*np.sin((x-y)*65+warp*4)*np.cos((x+y)*78+wave*4)
        depth=clamp(-edge*8)
        south=clamp(.65-(x+y*.84)*.34)
        base = .18+.27*south+.18*depth+.15*broad+.10*grain
        if phase:
            base += .12*clamp(1-r)*(1+.3*sin(angle))
        ridge = np.exp(-np.abs(edge+.027)*47) * (.5+.5*south)
        spec = np.exp(-((x+.38)**2+(y+.36)**2)*13)+.5*np.exp(-((x-.59)**2+(y-.38)**2)*34)
        orbit=np.exp(-((x+.48*cos(angle))**2+(y+.48*sin(angle))**2)*11)
        extra = 15*vein+34*spec+55*ridge+orbit*(13+10*phase)
        rim_color = np.stack([
            base*(.48*chan+45)+extra*.72+chan*vein*.33
            for chan in rgb
        ], axis=2)
        mask = clamp(.5-edge*self.size*.54)
        self.composite(np.minimum(rim_color,255), mask)
        if accents:
            outer = clamp(1-np.abs(edge+.012)*self.size*.15)
            self.composite(rgb, outer * (.42+.24*wave*wave) * (.55+.45*south))
            bevel = np.exp(-np.abs(edge+.047)*104)
            self.composite(lighten(rgb,.50), bevel * mask * (.2+.6*spec))
        return mask

    def finish(self):
        alpha=self.rgba[:,:,3]
        # Fade outer atlas pixels so bilinear/sampled cell edges cannot bleed.
        edge_fade=clamp((1-np.maximum(np.abs(self.x),np.abs(self.y)))*24)
        unpremul=np.zeros_like(self.rgba)
        np.divide(self.rgba[:,:,:3], alpha[:,:,None], out=unpremul[:,:,:3],
                  where=alpha[:,:,None]>.007)
        unpremul[:,:,3]=alpha*edge_fade*255
        return Image.fromarray(np.uint8(np.clip(unpremul+.5, 0, 255)), "RGBA")


def enemy(size, kind, frame):
    s=Surface(size)
    x,y,r,t=s.x,s.y,s.r,s.theta
    time=frame*tau/FRAMES
    pulse=sin(time)
    rgb=PALETTE[kind]
    if kind == 0: # soft cellular spore with spring-like lobes
        outer = r-star(t,7,.88+.025*pulse,.63,time*.15)
        inset = ring(r,.69+.02*pulse,.024)
        lum = pods(x,y,7,.71,.086,.055)
    elif kind == 1: # narrow arrowhead, unmistakable in motion
        outer = poly(x,y,[(0,-.94),(.25,-.61),(.51,-.17),(.65,.48),(.26,.32),
                          (.24,.84),(0,.62),(-.24,.84),(-.26,.32),(-.65,.48),(-.51,-.17),(-.25,-.61)])
        inset = minimum(capsule(x,y,-.37,.35,-.10,.09,.024),
                        capsule(x,y,.37,.35,.10,.09,.024))
        lum = minimum(capsule(x,y,-.57,.47,-.28,.38,.021),capsule(x,y,.57,.47,.28,.38,.021))
    elif kind == 2: # stacked brake-plate armor
        outer = poly(x,y,[(-.63,-.69),(.63,-.69),(.88,-.44),(.86,.43),(.52,.77),(-.52,.77),(-.86,.43),(-.88,-.44)])
        outer = np.maximum(outer,.07+.021*pulse-np.abs(y))  # readable gaps between segments
        inset = minimum(capsule(x,y,-.60,-.56,.60,-.56,.027),
                        capsule(x,y,-.55,.59,.55,.59,.027))
        lum = pods(x,y,4,.72,.07,.037,tau/8)
    elif kind == 3: # mitosis; two nascent halves physically pull apart
        gap=.36+.042*pulse
        outer=minimum(dist(x,y,-gap,0,.49,.79),dist(x,y,gap,0,.49,.79))
        outer=np.maximum(outer,.03-np.abs(x)/(1+.05*pulse))
        inset=minimum(ring(np.hypot((x-gap)*1.17,y*.88),.51,.017),
                      ring(np.hypot((x+gap)*1.17,y*.88),.51,.017))
        lum = minimum(dist(x,y,-.51,-.58,.045,.086),dist(x,y,.51,.58,.045,.086))
    elif kind == 4: # four-leaf support body, pale green cross-ends
        outer=minimum(pods(x,y,4,.47,.41,.32),dist(x,y,0,0,.67))
        inset=pods(x,y,4,.60+.045*pulse,.12,.17)
        lum=minimum(capsule(x,y,-.71,0,-.52,0,.047),capsule(x,y,.71,0,.52,0,.047),
                    capsule(x,y,0,-.71,0,-.52,.047),capsule(x,y,0,.71,0,.52,.047))
    elif kind == 5: # layered shield cell, geometric hex versus the other round actors
        outer = hexagon(x,y,.75,tau/12)
        inset = np.abs(hexagon(x,y,.66+.023*pulse,tau/12))-.025
        lum = pods(x,y,6,.73,.11,.050,tau/12)
    elif kind == 6: # sulphur-tipped mine has high, unmistakable spikes
        outer=r-star(t,8,.95+.015*pulse,.57,tau/16)
        inset=ring(r,.63,.03)
        lum=pods(x,y,8,.79+.02*pulse,.082,.046,tau/16)
    else: # flower-shaped carrier: disconnect the pod rim from the cocoon
        outer=minimum(dist(x,y,0,0,.62),pods(x,y,5,.72+.03*pulse,.16,.11,time*.15))
        inset=ring(r,.56,.019)
        lum=pods(x,y,5,.73+.03*pulse,.072,.054,time*.15)
    s.body(outer,rgb,kind,frame,0)
    s.light(np.maximum(inset,outer+.018),rgb,.78,.014,.72)
    s.light(np.maximum(lum,outer+.014),lighten(rgb,.36),.84,.018,.90)
    return s.finish()


def boss(size, kind, phase, frame):
    s=Surface(size)
    x,y,r,t=s.x,s.y,s.r,s.theta
    time=frame*tau/FRAMES
    pulse=sin(time)
    hot=.110*phase
    rgb=BOSS[kind]
    if phase:
        rgb=tuple(round(c*.77+d*.23) for c,d in zip(rgb,(255,112,151)))
    if kind == 0: # Javelin ram; expanding paired side thrusters
        w=.87+.068*phase+.019*pulse
        outer=poly(x,y,[(0,-.94),(.26,-.77),(.50,-.45),(w,.40),(.67,.59),
                        (.26,.32),(.40,.81),(0,.67),(-.40,.81),(-.26,.32),(-.67,.59),(-w,.40),(-.50,-.45),(-.26,-.77)])
        inset=minimum(capsule(x,y,-.70,.41,-.37,-.17,.028),capsule(x,y,.70,.41,.37,-.17,.028))
        node=jets(x,y,.28,.61,.087+hot*.25,.22+.04*pulse)
        bright=minimum(capsule(x,y,-.55,.45,-.28,.31,.04),capsule(x,y,.55,.45,.28,.31,.04))
    elif kind == 1: # Split armor jaws; panels separate decisively in phase 2
        w=.06+hot+.021*pulse
        sides=np.maximum(np.abs(x)-.85,w-np.abs(x))
        outer=np.maximum(sides,np.abs(y)-(.61+.20*clamp((.69-np.abs(x))*2)))
        outer=np.maximum(outer,(np.abs(x)+np.abs(y)-1.44)*.707)
        outer=np.maximum(outer, .11+hot*.6-np.abs(y-.18)*.96-np.abs(x)*.20)
        inset=minimum(ring(np.hypot(x,y*.84),.67,.029),ring(np.hypot(x,y*.88),.85,.024))
        node=pods(x,y,4,.68,.17+hot,.092,tau/8)
        bright=pods(x,y,4,.78,.064,.036,tau/8)
    elif kind == 2: # Hex trap with separate hive pods
        rotor = .10*sin(time)
        outer=minimum(hexagon(x,y,.63),pods(x,y,6,.77,.13+hot,.119,rotor))
        inset=np.abs(hexagon(x,y,.53))-.030
        node=pods(x,y,6,.77,.069+hot*.36,.067,rotor)
        bright=minimum(ring(r,.55+.035*pulse,.022),node+.030)
    elif kind == 3: # Mitosis crescents open wide in the last phase
        gap=.34+hot+.035*pulse
        d1,d2=dist(x,y,gap,0,.51,.80),dist(x,y,-gap,0,.51,.80)
        outer=np.maximum(minimum(d1,d2),.045+hot*.5-np.abs(x))
        inset=minimum(np.abs(d1+.083)-.016,np.abs(d2+.083)-.016)
        node=minimum(dist(x,y,-gap-.16,-.44,.125,.18),dist(x,y,gap+.16,.44,.125,.18))
        bright=minimum(dist(x,y,-gap-.16,-.44,.047,.093),dist(x,y,gap+.16,.44,.047,.093))
    elif kind == 4: # Organic urticating membrane
        outer=r-star(t,9,.93,.67-hot*.42,.23*sin(time))
        inset=np.maximum(ring(r,.65+.026*pulse,.017),np.cos(t*9+.23*sin(time))*.05-.025)
        node=pods(x,y,9,.76,.101+hot*.45,.072,.23*sin(time)/9)
        bright=pods(x,y,9,.79,.055,.034,.23*sin(time)/9)
    elif kind == 5: # Gravity iris; three outer segments rotate inside a void
        rotor=time/3
        sector=np.cos(3*(t-rotor))
        outer=minimum(dist(x,y,0,0,.49+hot*.25),np.maximum(ring(r,.73,.18+hot*.2),.18-sector)*.65)
        inset=np.maximum(ring(r,.81,.032),.31-sector)
        node=pods(x,y,3,.78,.12+hot*.5,.087,rotor)
        bright=pods(x,y,3,.82,.055,.054,rotor)
    elif kind == 6: # Regrowing plant armor whose petals breathe outward
        w=.47+.026*pulse+hot
        outer=minimum(dist(x,y,0,0,.46),pods(x,y,5,w,.46-w*.10,.27-hot*.4,-tau/4,.04))
        inset=pods(x,y,5,w+.22,.15+hot,.093,-tau/4,.04)
        node=pods(x,y,5,w+.28,.08,.063,-tau/4,.04)
        bright=pods(x,y,5,w+.33,.038,.034,-tau/4,.04)
    else: # Mirror: rotating fragments beyond diamond facets
        turn=.062*sin(time)
        x1,y1=x*cos(turn)-y*sin(turn),x*sin(turn)+y*cos(turn)
        outer=minimum(np.abs(x1)*.86+np.abs(y1)-.67,
                      pods(x1,y1,4,.73+hot*.25,.18+hot*.3,.095,tau/8))
        inset=np.abs(np.abs(x1)*.86+np.abs(y1)-(.55+.024*pulse))-.020
        node=pods(x1,y1,4,.71+hot*.25,.12,.058,tau/8)
        bright=pods(x1,y1,4,.77+hot*.25,.055,.043,tau/8)
    s.body(outer,rgb,kind+4,frame,phase)
    # Decorative light stays inside the silhouette, never masquerading as a hazard.
    s.light(np.maximum(inset,outer+.016),rgb,.87,.014,.74)
    s.body(np.maximum(node,outer+.022),lighten(rgb,.28),kind+1,frame,phase)
    s.light(np.maximum(bright,outer+.018),lighten(rgb,.60),.90,.022,.94)
    if phase:
        fringe = np.maximum(ring(r,.80+.024*pulse,.028),outer+.023)
        s.light(np.maximum(fringe,.19-np.sin(t*(3+kind%3)+time*.25)*.37),lighten(rgb,.49),.93,.017,.82)
    return s.finish()


def ship(size, kind, phase, frame):
    s=Surface(size)
    x,y,r,t=s.x,s.y,s.r,s.theta
    time=frame*tau/FRAMES
    pulse=sin(time)
    ax=np.abs(x)
    rgb=SHIPS[kind]
    # The four silhouettes are not hue swaps: delta, scythe, survey wing and Ares.
    shapes=(
        [(0,-.88),(.26,-.54),(.29,-.16),(.78,.32),(.83,.62),(.51,.52),(.29,.64),(.11,.50),(0,.61)],
        [(0,-.78),(.18,-.56),(.27,-.23),(.61,-.35),(.80,-.62),(.91,-.24),(.89,.31),(.49,.59),(.20,.47),(0,.66)],
        [(0,-.80),(.23,-.56),(.31,-.28),(.84,-.09),(.91,.34),(.60,.54),(.24,.54),(.16,.71),(0,.63)],
        [(0,-.96),(.20,-.61),(.32,-.35),(.52,-.43),(.66,-.32),(.86,.12),(.85,.55),(.39,.66),(.25,.53),(0,.67)],
    )
    outline=shapes[kind]
    points=outline+list((-a,b) for a,b in reversed(outline[1:-1]))
    hull=poly(x,y,points)
    tip=.60+.27*phase+.038*pulse
    vent=jets(x,y,.35,.50,.035+.037*phase,tip-.47)
    s.light(vent,rgb,.78,.023,.82)
    s.body(hull,lighten(rgb,.44),kind+4,frame,phase)
    wings=np.maximum(hull+.026,.27-ax)
    s.body(wings,rgb,kind+2,frame,phase)
    nose=minimum(dist(x,y,0,-.34,.154,.37),dist(x,y,0,.09,.13,.36))
    s.body(nose,(45,76,108),kind,frame,phase)
    cockpit=dist(x,y,0,-.31,.092,.225)
    s.body(cockpit,lighten(rgb,.50),kind+1,frame,phase)
    flanks=minimum(capsule(x,y,-.71,.26,-.38,.22,.025),capsule(x,y,.71,.26,.38,.22,.025))
    variable=minimum(dist(x,y,.35,.52,.099,.053),dist(x,y,-.35,.52,.099,.053))
    s.light(np.maximum(minimum(flanks,variable),hull+.018),lighten(rgb,.36),.89,.016,.95)
    ridge=np.maximum(hull+.024,np.abs(ax - .51+.052*pulse)-.022)
    if phase:
        s.light(np.maximum(ridge,.16-y),rgb,.75,.022,.70)
    return s.finish()


def emit(spec):
    tag, kind, phase, size, out = spec
    funcs={"enemy":enemy,"boss":boss,"ship":ship}
    file=f"enemy-{kind}.webp" if tag=="enemy" else f"{tag}-{kind}-{phase}.webp"
    image=Image.new("RGBA",(size*COLUMNS,size*ROWS))
    digests=[]
    for i in range(FRAMES):
        pic=funcs[tag](size,kind,i) if tag=="enemy" else funcs[tag](size,kind,phase,i)
        digests.append(hashlib.sha256(pic.tobytes()).hexdigest())
        image.paste(pic,(size*(i%COLUMNS),size*(i//COLUMNS)))
    if len(set(digests)) != FRAMES:
        raise ValueError(f"{file}: duplicate rendered frame")
    path=Path(out)/file
    image.save(path,"WEBP",lossless=False,quality=98,method=4,exact=False)
    label={"enemy":ARC,"boss":BOSS_ARC,"ship":SHIP_ARC}[tag][kind]
    return file, path.stat().st_size, label, size, tag, phase, len(set(digests))


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--out",type=Path,default=TARGET)
    parser.add_argument("--workers",type=int,default=4)
    parser.add_argument("--sample-only",action="store_true")
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    jobs=[("enemy",k,0,416,str(args.out)) for k in ENEMIES]
    jobs += [("boss",k,p,576,str(args.out)) for k in range(8) for p in (0,1)]
    jobs += [("ship",k,p,448,str(args.out)) for k in range(4) for p in (0,1)]
    if args.sample_only:
        jobs=[jobs[0],jobs[9],jobs[-1]]
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        report=list(pool.map(emit,jobs))
    report.sort()
    inventory=[{"file":f,"bytes":n,"style":label,"cell":size,"meaning":tag,"state":p,"unique_frames":count}
               for f,n,label,size,tag,p,count in report]
    (args.out/"atlas.json").write_text(json.dumps({"columns":COLUMNS,"rows":ROWS,"sheets":inventory},
                                                indent=2)+"\n",encoding="utf-8")
    print(f"{len(report)} atlas images; {sum(row[1] for row in report):,} bytes; {sum(row[-1] for row in report)} action frames")


if __name__=="__main__":
    main()
