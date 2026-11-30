package com.z2846852.better;

import java.util.ArrayList;
import java.util.Random;

/** Fixed-step, device-independent simulation. No Android or rendering dependency. */
final class VirusModel {
    static final float W=360, H=600, SHIP_R=11;
    static final int NONE=0, SPREAD=1, MISSILE=2, LASER=3;
    static final int READY=0, RUNNING=1, WON=2, LOST=3;
    static final int[] COLORS={0xFFFE6B91,0xFF9F83FF,0xFFFFBD59,0xFF49D9AA,0xFF5EB8FF};
    static final class Virus {
        float x,y,vx,vy,r,flash;
        int hp,maxHp,depth,color;
        Virus(float x,float y,float vx,float vy,float r,int hp,int depth,int color){
            this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.r=r;
            this.hp=this.maxHp=hp;this.depth=depth;this.color=color;
        }
    }
    static final class Shot {
        float x,y,vx,vy,r; int damage,kind;
        Shot(float x,float y,float vx,float vy,float r,int damage,int kind){
            this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.r=r;this.damage=damage;this.kind=kind;
        }
    }
    static final class Burst {
        float x,y,vx,vy,life,full,r; int color;
        Burst(float x,float y,float vx,float vy,float life,float r,int color){
            this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.life=this.full=life;this.r=r;this.color=color;
        }
    }
    final ArrayList<Virus> viruses=new ArrayList<>();
    final ArrayList<Shot> shots=new ArrayList<>();
    final ArrayList<Burst> bursts=new ArrayList<>();
    final Random random=new Random(), effects=new Random();
    int level=1,power=1,rate=1,sideLevel=1,side=NONE;
    int state=READY,coins=0,score=0,kills=0,spawned=0,total=0,combo=0;
    int hitSerial=0,killSerial=0;
    float shipX=W/2,shipY=H-65,targetX=shipX,targetY=shipY;
    float spawnClock,shotClock,sideClock,time,comboClock,laserFlash,laserX;
    static int cost(int upgradeLevel){return 30+upgradeLevel*25;}
    static int unlock(int type){return type==SPREAD?2:type==MISSILE?4:type==LASER?7:1;}
    static int reward(int level,boolean win,int coins){return Math.max(0,coins)+(win?30+Math.min(200,level)*5:0);}
    static int hpFor(int level,int depth){return (int)Math.min(200000L,(long)(8+depth*7)*(3L+Math.min(level,10000))/4);}
    static float clamp(float x,float low,float high){return Math.max(low,Math.min(high,x));}
    void start(int level,int power,int rate,int side,int sideLevel){
        this.level=Math.max(1,Math.min(10000,level));this.power=Math.max(1,Math.min(1000,power));
        this.rate=Math.max(1,Math.min(30,rate));this.side=side>=0&&side<=LASER&&this.level>=unlock(side)?side:NONE;
        this.sideLevel=Math.max(1,Math.min(1000,sideLevel));
        random.setSeed(81731L*this.level+91);
        viruses.clear();shots.clear();bursts.clear();
        coins=score=kills=spawned=combo=0;hitSerial=killSerial=0;
        total=9+Math.min(25,this.level/2);spawnClock=.1f;shotClock=sideClock=time=comboClock=laserFlash=0;
        shipX=targetX=W/2;shipY=targetY=H-65;state=RUNNING;
    }
    void aim(float x,float y){targetX=clamp(x,SHIP_R+3,W-SHIP_R-3);targetY=clamp(y,44,H-18);}
    void spawn(){
        int depth=(spawned%6==5||level%5==0&&spawned==total-1)?2:spawned%3==2?1:0;
        float r=depth==2?37:depth==1?27:18;
        float x=r+random.nextFloat()*(W-2*r);
        float vx=(random.nextBoolean()?1:-1)*(35+random.nextFloat()*40);
        float vy=45+random.nextFloat()*25+Math.min(level,60)*.6f;
        int hp=hpFor(level,depth);
        viruses.add(new Virus(x,44+r,vx,vy,r,hp,depth,COLORS[random.nextInt(COLORS.length)]));
        spawned++;
    }
    void shoot(float x,float y,float vx,float vy,int damage,int kind){
        if(shots.size()<300)shots.add(new Shot(x,y,vx,vy,kind==MISSILE?4:2.8f,damage,kind));
    }
    void fire(){
        int damage=2+power*2;
        int count=power>=12?3:power>=5?2:1;
        for(int i=0;i<count;i++){
            float d=i-(count-1)*.5f;
            shoot(shipX+d*10,shipY-12,d*18,-510,damage,NONE);
        }
    }
    void fireSide(){
        int damage=3+sideLevel*3;
        if(side==SPREAD){for(int i=-2;i<=2;i++)shoot(shipX,shipY-13,i*85,-420,damage,SPREAD);}
        else if(side==MISSILE){shoot(shipX-11,shipY-9,-35,-310,damage*2,MISSILE);shoot(shipX+11,shipY-9,35,-310,damage*2,MISSILE);}
        else if(side==LASER){
            laserX=shipX;laserFlash=.13f;
            for(int i=viruses.size()-1;i>=0;i--){
                Virus v=viruses.get(i);
                if(v.y<shipY&&Math.abs(v.x-shipX)<v.r+9)hit(i,damage*3);
            }
        }
    }
    void hit(int index,int damage){
        Virus v=viruses.get(index);
        v.hp-=damage;v.flash=.10f;hitSerial++;
        if(v.hp>0)return;
        viruses.remove(index);kills++;killSerial++;combo++;comboClock=1.5f;
        coins+=v.depth+1;score+=v.maxHp+combo;
        explode(v.x,v.y,v.color,v.depth==2?20:10);
        if(v.depth>0){
            int depth=v.depth-1;float r=depth==1?27:18;
            for(int sign=-1;sign<=1;sign+=2){
                float x=clamp(v.x+sign*r*.60f,r,W-r),y=clamp(v.y,r+44,H-r);
                viruses.add(new Virus(x,y,v.vx*.45f+sign*78,v.vy*.6f-sign*35,r,Math.max(1,v.maxHp/3),depth,v.color));
            }
        }
    }
    void explode(float x,float y,int color,int count){
        for(int i=0;i<count&&bursts.size()<240;i++){
            double a=effects.nextDouble()*Math.PI*2;float speed=30+effects.nextFloat()*150;
            bursts.add(new Burst(x,y,(float)Math.cos(a)*speed,(float)Math.sin(a)*speed,.25f+effects.nextFloat()*.30f,2+effects.nextFloat()*4,color));
        }
    }
    static boolean overlap(float x,float y,float r,float xx,float yy,float rr){
        float dx=x-xx,dy=y-yy,sum=r+rr;return dx*dx+dy*dy<sum*sum;
    }
    void step(float dt){
        if(state!=RUNNING)return;
        dt=clamp(dt,0,.034f);time+=dt;
        comboClock-=dt;if(comboClock<=0)combo=0;laserFlash=Math.max(0,laserFlash-dt);
        float follow=Math.min(1,dt*25);
        shipX+=(targetX-shipX)*follow;shipY+=(targetY-shipY)*follow;
        spawnClock-=dt;
        if(spawned<total&&spawnClock<=0){spawn();spawnClock=Math.max(.38f,1.05f-level*.018f);}
        shotClock-=dt;
        if(shotClock<=0){fire();shotClock=Math.max(.065f,.27f/(1+rate*.13f));}
        sideClock-=dt;
        if(side!=NONE&&sideClock<=0){fireSide();sideClock=side==LASER?1.25f:side==MISSILE?.95f:.65f;}
        for(Virus v:viruses){
            v.x+=v.vx*dt;v.y+=v.vy*dt;v.flash=Math.max(0,v.flash-dt);
            if(v.x<v.r){v.x=v.r;v.vx=Math.abs(v.vx);}
            if(v.x>W-v.r){v.x=W-v.r;v.vx=-Math.abs(v.vx);}
            if(v.y<44+v.r){v.y=44+v.r;v.vy=Math.abs(v.vy);}
            if(v.y>H-v.r){v.y=H-v.r;v.vy=-Math.abs(v.vy);}
        }
        for(int i=0;i<viruses.size();i++)for(int j=i+1;j<viruses.size();j++){
            Virus a=viruses.get(i),b=viruses.get(j);
            float dx=b.x-a.x,dy=b.y-a.y,sum=a.r+b.r;
            float ds=dx*dx+dy*dy;
            if(ds>=sum*sum)continue;
            float d=(float)Math.sqrt(ds),nx=d<.001f?1:dx/d,ny=d<.001f?0:dy/d;
            float push=(sum-d)*.5f;
            a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;
            float approach=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
            if(approach>0){a.vx-=approach*nx;a.vy-=approach*ny;b.vx+=approach*nx;b.vy+=approach*ny;}
        }
        for(int i=shots.size()-1;i>=0;i--){
            Shot s=shots.get(i);
            if(s.kind==MISSILE&&!viruses.isEmpty()){
                Virus near=null;float dist=Float.MAX_VALUE;
                for(Virus v:viruses){
                    if(v.y>s.y+20)continue;
                    float dx=v.x-s.x,dy=v.y-s.y,dd=dx*dx+dy*dy;
                    if(dd<dist){dist=dd;near=v;}
                }
                if(near!=null&&dist>1){
                    float len=(float)Math.sqrt(dist),f=Math.min(1,dt*6);
                    s.vx+=(300*(near.x-s.x)/len-s.vx)*f;
                    s.vy+=(300*(near.y-s.y)/len-s.vy)*f;
                }
            }
            s.x+=s.vx*dt;s.y+=s.vy*dt;
            if(s.y<30||s.y>H+10||s.x<0||s.x>W){shots.remove(i);continue;}
            for(int j=viruses.size()-1;j>=0;j--){
                Virus v=viruses.get(j);
                if(overlap(s.x,s.y,s.r,v.x,v.y,v.r)){
                    hit(j,s.damage);shots.remove(i);break;
                }
            }
        }
        for(int i=bursts.size()-1;i>=0;i--){
            Burst b=bursts.get(i);b.life-=dt;if(b.life<=0){bursts.remove(i);continue;}
            b.x+=b.vx*dt;b.y+=b.vy*dt;
        }
        for(Virus v:viruses)if(overlap(shipX,shipY,SHIP_R,v.x,v.y,v.r*.83f)){
            explode(shipX,shipY,0xFFFFE9AA,28);state=LOST;return;
        }
        if(spawned==total&&viruses.isEmpty())state=WON;
    }
}
