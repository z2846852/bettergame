#!/usr/bin/env python3
"""Paint the four original dark-field specimens. Offline; Pillow is needed only to regenerate the art."""
from pathlib import Path
import math
import random
from PIL import Image, ImageDraw, ImageFilter

S = 768
ROOT = Path(__file__).resolve().parents[1] / "app/src/main/assets/virus/microlens"
ROOT.mkdir(parents=True, exist_ok=True)
TAU = math.tau
def xy(a,r,sy=1): return (math.cos(a)*r,math.sin(a)*r*sy)
def mix(a,b,t): return tuple(round(x*(1-t)+y*t) for x,y in zip(a,b))
def rgb(x):return tuple(bytes.fromhex(x))
def pos(p):return tuple(round((v+1)*S/2) for v in p)
def add(*ps):return tuple(map(sum,zip(*ps)))
def line(ps, col, width):d.line([pos(p) for p in ps],fill=col,width=max(1,round(S*width/2)),joint="curve")
def poly(ps,col):d.polygon([pos(p) for p in ps],fill=col)
def circle(p,r,col):
 x,y=p;d.ellipse([pos((x-r,y-r)),pos((x+r,y+r))],fill=col)
def path(fn,n=240):return [fn(i/n) for i in range(n+1)]
def glow_save(name):
 # Subtle optical diffraction, not a baked opaque black square.
 haze=im.filter(ImageFilter.GaussianBlur(S*.013))
 haze.putalpha(haze.getchannel("A").point(lambda x:round(x*.58)))
 haze.alpha_composite(im)
 haze.resize((576,576),Image.Resampling.LANCZOS).save(ROOT/(name+".webp"),format="WEBP",quality=91,method=6)
def new():
 global im,d
 im=Image.new("RGBA",(S,S)); d=ImageDraw.Draw(im)
def coil():
 new()
 # A coiled ammonite cutaway: chambers widen logarithmically, not concentric circles.
 def r(a):return .083*math.exp(.171*a)
 end=math.pi*4.32
 a0=-.5
 mids=rgb("71e8f3");hi=rgb("f7e7b0")
 for i in range(320):
  a=end*i/320;b=end*(i+1)/320
  def pt(t,s):return xy(t+a0,r(t)*s,.83)
  scale=(a/end)**1.12
  col=mix(rgb("102934"),mids,.13+.45*scale*(.50+.50*math.sin(a*2-.65)))
  poly([pt(a,.365),pt(a,1),pt(b,1),pt(b,.365)],(*col,243))
 # Triple-line iridescent nacre rim, inner spiral channels.
 for j in range(9):
  s=.87+j*.016
  line(path(lambda t:pt(t*end,s),480),(*mix(mids,hi,j/9),int(68+145*j/9)),.004+(j==7)*.005)
 for j in range(63):
  a=(j+.1)/63*end
  def rib(t):
   u=.36+.59*t
   return pt(a+.15*math.sin(t*math.pi)-.11*t,u)
  line(path(rib,35),(*mix(mids,hi,(j%3)*.22),145 if j%3 else 226),.003+.006*r(a))
  if j%2==0:circle(rib(.90),.008*r(a),(*hi,212))
 # Fine internal lamellae, only in the exposed shell.
 for j in range(9):line(path(lambda t:pt(t*end,.39+.044*j),360),(*mids,38),.0018)
 glow_save("nautilus")
def diatom():
 new();hi=rgb("fbdea0"); mid=rgb("ffc35d")
 def point(t,u):
  x=t*1.03;y=u*.40*max(0,1-abs(t)**1.45)**.7
  return (x*.90-y*.435,x*.435+y*.90)
 for side in (-1,1):
  pts=path(lambda z:point(z*2-1,side),170)
  poly([point(-1,0),*pts,point(1,0)],(91,58,34,230));line(pts,(*hi,247),.014)
  for j in range(1,6):
   line(path(lambda z:point(z*2-1,side*(1-.035*j)),150),(*mix(mid,hi,j/6),133-j*12),.004)
 for i in range(57):
  t=(i-28)/29
  for side in (-1,1):
   fn=lambda v:point(t-(1-t*t)*.067*math.sin(math.pi*v),side*(.11+.73*v))
   line(path(fn,42),(*mix(mid,hi,(i%5)/7),235),.0055)
   for j in range(3,9):
    p=fn(j/10);circle(p,.007 if abs(t)<.82 else .005,(255,239,185,210))
 line(path(lambda z:point(z*2-1,0),120),(*hi,255),.013)
 for t in (-.46,0,.46):
  p=point(t,0);circle(p,.025,(*hi,240));circle(p,.017,(93,48,56,255))
 glow_save("diatom")
def fan():
 new(); warm=rgb("ff9eb1"); rim=rgb("ffdcce"); deep=rgb("9c506d")
 for j in range(34):
  a=j/33
  theta=-2.74+2.8*a
  length=.97+.17*math.sin(a*3)-.10*math.cos(a*16)
  def fn(t):
   rot=theta+.27*math.sin(2.5*t+a*4)+.09*math.sin(t*6)*a
   return (.085+t*length*math.cos(rot),.36+t*length*math.sin(rot))
  line(path(fn,65),(*mix(deep,warm,a),235),.013)
  for k in range(4,29):
   t=k/31
   x,y=fn(t);x2,y2=fn(t+.002);ang=math.atan2(y2-y,x2-x)
   for side in (-1,1):
    q=.012+.041*math.sin(t*math.pi)
    aa=ang+side*(.79+.11*math.sin(t*9))
    tip=add((x,y),xy(aa,q));line([(x,y),tip],(*mix(warm,rim,t*.9),224),.0033)
    if k%3==0:circle(tip,.005,(*rim,200))
  circle(fn(.997),.009,(*rim,234))
 for k in range(9):
  def root(t):return (.083+(k-4)*.018*t+.09*math.sin(t*4+k*.23)*t,.36+t*.32)
  line(path(root,30),(*mix(deep,rim,k/12),203),.009)
 glow_save("sea-fan")
def lattice():
 new(); hi=rgb("e7dcff");mid=rgb("b99cff");edge=rgb("8cd1ff")
 # Glass-shell radiolarian: pentagonal struts over a lit spherical lattice.
 rng=random.Random(504)
 for k in range(18):
  a=k*TAU/18+.065
  radius=.68+rng.random()*.29
  tip=xy(a,radius,.91)
  left=add(xy(a,.31),xy(a+math.pi/2,.047));right=add(xy(a,.31),xy(a-math.pi/2,.047))
  poly([left,tip,right,xy(a,.47)],(*mix(mid,edge,k%2),114))
  line([left,tip,right],(*hi,205),.006)
  for b in range(4):
   r=.44+b*.045
   line([add(xy(a,r),xy(a+math.pi/2,.023*(1-.13*b))),add(xy(a,r+.036),xy(a-math.pi/2,.016))],(*edge,128),.004)
 R=.50
 def project(lat,lon):
  x=math.cos(lat)*math.sin(lon);y=math.sin(lat);z=math.cos(lat)*math.cos(lon)
  xx=x*.96-y*.28;yy=y*.96+x*.28
  return (R*xx,R*yy),z
 circle((0,0),R, (47,37,90,238))
 for lat in range(-5,5):
  for lon in range(24):
   theta=(lon+(lat%2)*.5)*TAU/24
   p,z=project(lat*math.pi/11,theta)
   if z<-.035:continue
   for dt,dl in ((0,TAU/24),(math.pi/11,TAU/48),(math.pi/11,-TAU/48)):
    q,zz=project(lat*math.pi/11+dt,theta+dl)
    if zz>-.05:line([p,q],(*mix(mid,edge,max(0,min(1,z))),int(90+139*max(0,z))),.007)
   circle(p,.009,(*hi,235))
 line(path(lambda t:xy(t*TAU,R),240),(*hi,219),.013)
 glow_save("radiolarian")
if __name__=="__main__":coil();diatom();fan();lattice()
