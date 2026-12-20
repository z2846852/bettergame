package com.z2846852.better;

/**
 * One optional manoeuvre per wave. Its physics run in the same fixed clock as the ship.
 * Succeeding grants a battlefield tool and a small purse; missing never blocks a clear.
 */
final class VirusRelay {
    static final int FORK=0, LENS=1, DRONE=2, CHAIN=3, STRIKE=4, GRAZE=5, LOCK=6;
    static final String[] NAMES={"双门","光棱","护航","串星","天火","擦身","破核"};
    static final String[] HINTS={"拖动穿门：橙色散射，青色加盾","对准金棱镜开火，折射激光","跟住绿圈半秒，唤醒僚机",
            "按顺序穿过 ① ②，释放闪电","轻点敌群，召唤轨道轰炸","擦过敌人再拉开，冻结全场","击中首领金色弱点，打断蓄力"};
    static final int[] COLORS={0xffff9350,0xffffdc7b,0xff6bffce,0xffd0acff,0xffff9978,0xff8deaff,0xffffdc7b};
    static final String[] REWARDS={"散射弹幕","光棱炮","僚机出击","连锁雷暴","天火打击","冰封全场","弱点击破","护盾 +1"};
    static final float RING=34, DRONE_TIME=.52f, MARK=24, LENS_RADIUS=24;
    // 120 distinct non-boss permutations of three out of six; 30 distinct pairs + the core.
    // The lead changes every stage, rather than six adjacent levels sharing a tutorial.
    static int task(int level,int wave){
        int i=Math.max(level,1)-1, sector=i/5, node=i%5;
        boolean boss=node==4;
        int rank=boss?(sector*7+4)%30:((sector%30)*4+node)*7%120;
        int first=rank%6;
        if(wave<=1)return first;
        int second=(first+1+rank/6%5)%6;
        if(wave==2)return second;
        if(boss)return LOCK;
        int offset=rank/30;
        for(int k=1;k<=5;k++){
            int t=(second+k)%6;
            if(t!=first&&offset--==0)return t;
        }
        throw new AssertionError();
    }
    static String route(int level){
        return NAMES[task(level,1)]+"   ›   "+NAMES[task(level,2)]+"   ›   "+NAMES[task(level,3)];
    }

    int wave,kind,success,stageSuccess,gold,mask,serial,shots,bonus,lastReward=-1;
    float age,x,y,x2,y2,hold,ticker,scatter,laser,wing,bolt,shock,flash,meteor,tx,ty,wingX,wingY;
    boolean open,locked;
    private int direction;
    private VirusModel.Virus grazeTarget,core;
    private float previousGap;

    void start(){
        success=gold=serial=0;
        next();
    }
    void next(){
        wave=mask=stageSuccess=0;
        wing=bolt=laser=scatter=meteor=flash=shock=0;
        open=false;
        grazeTarget=core=null;
    }
    /** Authored tactical waves teach one thing at a time; don't spawn old auxiliary cards. */
    void suspendTactical(){
        wave=0;open=false;locked=false;grazeTarget=core=null;
        wing=bolt=laser=scatter=meteor=flash=shock=0;
    }
    private void beginWave(VirusModel m){
        wave=m.wave();
        kind=task(m.level,wave);
        direction=((m.level+wave)&1)==0?1:-1;
        hold=age=0;
        shots=0;
        grazeTarget=core=null;
        open=true;
        locked=false;
    }
    void step(VirusModel m,float dt){
        if(wave!=m.wave())beginWave(m);
        age+=dt;
        scatter=Math.max(0,scatter-dt);wing=Math.max(0,wing-dt);bolt=Math.max(0,bolt-dt);
        flash=Math.max(0,flash-dt);shock=Math.max(0,shock-dt);laser=Math.max(0,laser-dt);
        if(meteor>0){
            meteor-=dt;
            if(meteor<=0)impact(m);
        }
        if(wing>0){
            wingX+=(VirusModel.clamp(m.shipX+direction*49,21,339)-wingX)*Math.min(1,dt*9);
            wingY+=(m.shipY-31-wingY)*Math.min(1,dt*9);
        }
        if(laser>0||bolt>0||wing>0){
            ticker-=dt;
            if(ticker<=0){
                if(wing>0)m.shoot(wingX,wingY,0,-397,m.scaled(m.mainShotDamage())*2,VirusModel.MISSILE);
                if(laser>0)prism(m);
                if(bolt>0)storm(m);
                ticker=.26f;
            }
        }
        if(!open)return;
        switch(kind){
            case FORK:
                x=86+direction*18*(float)Math.sin(age*1.8);x2=x+188;
                y=y2=Math.min(523,393+age*76);
                if(inside(m,x,y,RING))award(m,x,y,FORK);
                else if(inside(m,x2,y2,RING))award(m,x2,y2,7);
                break;
            case LENS:
                x=180+direction*97*(float)Math.cos(age*1.5);y=339+24*(float)Math.sin(age*1.85);
                break;
            case DRONE:
                x=180+direction*94*(float)Math.cos(age*1.55);y=464+(float)Math.sin(age*1.55)*32;
                locked=inside(m,x,y,44);
                hold=VirusModel.clamp(hold+dt*(locked?1:-.35f),0,DRONE_TIME);
                if(hold>=DRONE_TIME)award(m,x,y,DRONE);
                break;
            case CHAIN:
                x=180-direction*88;x2=180+direction*88;y=510;y2=427;
                if(!locked&&inside(m,x,y,RING)){
                    locked=true;
                    m.effect(VirusModel.FX_ARC,x,y,x2,y2,20,.34f,COLORS[CHAIN]);
                    m.effect(VirusModel.FX_STAR,x,y,74,.45f,COLORS[CHAIN]);
                }
                if(locked&&inside(m,x2,y2,RING))award(m,x2,y2,CHAIN);
                break;
            case GRAZE:
                graze(m);
                break;
            case LOCK:
                core=null;
                for(int i=0;i<m.viruses.size();i++){
                    VirusModel.Virus v=m.viruses.get(i);
                    if(v.type==VirusModel.BOSS&&v.y>67){
                        core=v;
                        x=v.x+(float)Math.sin(age*2)*v.r*.78f;
                        y=v.y+v.r*.84f;
                        break;
                    }
                }
                break;
            default:break; // STRIKE is armed by a real tap, never by a drag.
        }
    }
    boolean hasCore(){return core!=null;}
    private static boolean inside(VirusModel m,float x,float y,float radius){
        return VirusModel.overlap(m.shipX,m.shipY,0,x,y,radius);
    }
    private void graze(VirusModel m){
        if(grazeTarget!=null){
            float gap=gap(m,grazeTarget);
            if(m.invulnerable>0||gap<0||!m.viruses.contains(grazeTarget)){grazeTarget=null;}
            else if(gap>=27&&gap>previousGap){
                award(m,m.shipX,m.shipY,GRAZE);
                grazeTarget=null;return;
            }else previousGap=gap;
        }
        if(grazeTarget==null&&m.invulnerable<=0){
            for(int i=0;i<m.viruses.size();i++){
                VirusModel.Virus v=m.viruses.get(i);
                float gap=gap(m,v);
                if(gap>0&&gap<21){
                    previousGap=gap;
                    grazeTarget=v;break;
                }
            }
        }
        locked=grazeTarget!=null;
        if(locked){x=grazeTarget.x;y=grazeTarget.y;}
    }
    private static float gap(VirusModel m,VirusModel.Virus v){
        return (float)Math.hypot(v.x-m.shipX,v.y-m.shipY)-v.r*.83f-VirusModel.SHIP_R;
    }
    boolean tap(VirusModel m,float px,float py){
        if(!open||kind!=STRIKE||m.state!=VirusModel.RUNNING||py<44||py>600||px<0||px>360)return false;
        tx=px;ty=py;
        meteor=.32f;
        award(m,px,py,STRIKE);
        return true;
    }
    void shot(VirusModel m,VirusModel.Shot s){
        if(!open||s.kind!=VirusModel.NONE||kind!=LENS&&kind!=LOCK)return;
        if(kind==LOCK&&core==null)return;
        if(!VirusModel.overlap(s.x,s.y,s.r,x,y,kind==LENS?LENS_RADIUS:MARK))return;
        // Pass through the lens, never consume or count the same projectile twice.
        s.charged=true;
        if(++shots<3){
            m.effect(VirusModel.FX_STAR,x,y,30,.15f,COLORS[kind]);
            return;
        }
        if(kind==LOCK){
            // Aimed shots have already crossed this point; the actual blow follows in hit().
            if(!m.viruses.contains(core)){core=null;shots=0;return;}
            core.skillClock=2.2f;core.warning=0;core.shield=0;
            core.hp=Math.max(1,core.hp-core.maxHp/4);
        }
        award(m,x,y,kind);
    }
    void spread(VirusModel m,int damage){
        if(scatter<=0)return;
        for(int i=-2;i<=2;i++)if(i!=0)m.shoot(m.shipX+i*6,m.shipY-16,i*114,-474,damage,VirusModel.SPREAD);
    }
    private void award(VirusModel m,float px,float py,int reward){
        open=false;success++;serial++;stageSuccess++;mask|=1<<(wave-1);
        lastReward=reward;
        int color=reward==7?0xff61ffcf:COLORS[kind];
        m.effect(VirusModel.FX_RING,px,py,141,.52f,color);
        m.effect(VirusModel.FX_ARC,px,py,m.shipX,m.shipY,15,.22f,color);
        m.explode(px,py,color,18);
        bonus=Math.max(3,VirusBalance.gold(m.level)/25)*(stageSuccess==3?2:1);
        gold=(int)Math.min(Integer.MAX_VALUE,(long)gold+bonus);
        m.coins=(int)Math.min(Integer.MAX_VALUE,(long)m.coins+bonus);
        flash=1.3f;
        ticker=0;
        switch(reward){
            case FORK:scatter=4.0f;break;
            case LENS:laser=3.4f;break;
            case DRONE:wing=6;wingX=px;wingY=py;break;
            case CHAIN:bolt=1.55f;break;
            case GRAZE:
                m.invulnerable=Math.max(m.invulnerable,.8f);
                m.effect(VirusModel.FX_FROST,m.shipX,m.shipY,322,.74f,color);
                for(VirusModel.Virus v:m.viruses)v.slow=Math.max(v.slow,3.3f);
                break;
            case 7:
                m.shields++;m.invulnerable=Math.max(m.invulnerable,.66f);
                m.effect(VirusModel.FX_SHIELD,m.shipX,m.shipY,104,.57f,color);break;
            default:break;
        }
    }
    private void prism(VirusModel m){
        int damage=m.scaled(m.mainShotDamage())*2;
        // Sweep the fan as the ship moves, not a fixed buff to projectile damage.
        for(int j=-1;j<=1;j++){
            float slope=j*.30f;
            float len=Math.max(1,m.shipY-44);
            m.effect(VirusModel.FX_ARC,m.shipX,m.shipY-13,m.shipX+slope*len,44,8,.19f,COLORS[LENS]);
            for(int i=m.viruses.size()-1;i>=0;i--){
                VirusModel.Virus v=m.viruses.get(i);
                if(v.y+v.r<44||v.y>m.shipY)continue;
                if(Math.abs(v.x-m.shipX-slope*(m.shipY-v.y))<v.r+5)m.hit(i,damage);
            }
        }
    }
    private void storm(VirusModel m){
        float px=m.shipX,py=m.shipY;
        int count=0;
        for(int i=m.viruses.size()-1;i>=0&&count<5;i--){
            VirusModel.Virus v=m.viruses.get(i);
            if(v.y+v.r<44)continue;
            m.effect(VirusModel.FX_ARC,px,py,v.x,v.y,12,.22f,COLORS[CHAIN]);
            px=v.x;py=v.y;
            m.hit(i,m.scaled(m.mainShotDamage())*2);count++;
        }
    }
    private void impact(VirusModel m){
        m.effect(VirusModel.FX_BLAST,tx,ty,206,.50f,COLORS[STRIKE]);
        m.effect(VirusModel.FX_RING,tx,ty,282,.52f,COLORS[STRIKE]);
        m.explode(tx,ty,COLORS[STRIKE],47);
        m.shake=Math.max(.24f,m.shake);shock=.36f;
        for(int i=m.viruses.size()-1;i>=0;i--){
            VirusModel.Virus v=m.viruses.get(i);
            if(v.y+v.r<44||!VirusModel.overlap(v.x,v.y,v.r,tx,ty,108))continue;
            v.vx+=(v.x-tx)*2;v.vy+=(v.y-ty)*2;
            m.hit(i,(m.rebuilt?m.scaled(m.mainShotDamage())*6:Math.max(VirusBalance.hp(m.level)*2,m.scaled(m.mainShotDamage())*8)));
        }
    }
}
