package com.z2846852.better;

/**
 * A breakable casting enemy carried by selected campaign formations. It marks the pilot's
 * lane once, never tracks them afterward, and only strikes at the end of its wind-up.
 * The carrier is an already-budgeted member of the wave (including bosses); there are no
 * hidden summons, extra HP, timer-based wave wins, or saved progression changes.
 */
final class VirusGateFormation {
    static final int READY=0, WINDUP=1, STRIKE=2, BROKEN=3, SPENT=4;
    static final int AMBER=0xFFFFAD59, TEAL=0xFF70FFE2;
    int pattern, state, armor, armorMax;
    private int lastBossCast=-2;
    private float readyAge;
    float clock, duration, originY;
    final float[] lanes=new float[3];

    boolean bossTurn(VirusModel m, VirusModel.Virus v) {
        if(state==WINDUP||state==STRIKE||state==BROKEN)return true;
        // Preserve each boss's normal signature. One new attack when enraged, then
        // two normal casts must actually complete before the next twin gate.
        if(v.phase==1&&v.warning<=0&&v.skillClock<=0&&v.casts-lastBossCast>=2
                &&eligible(v)&&clearToCast(m)){
            pattern=2;
            begin(m,v);
            lastBossCast=v.casts;
            v.skillClock=VirusBoss.interval(v.bossKind,true);
            return true;
        }
        return false;
    }

    private static boolean eligible(VirusModel.Virus v){
        return v.hp>0&&v.y>=75&&v.y<=350&&v.tactics.jam<=0;
    }

    static boolean winding(VirusModel m){
        for(VirusModel.Virus v:m.viruses)if(v.gate.state==WINDUP)return true;
        return false;
    }

    private static boolean clearToCast(VirusModel m){
        if(winding(m))return false;
        for(VirusModel.Hazard h:m.hazards)if(h.pulse&&h.life>0)return false;
        return true;
    }

    private void begin(VirusModel m,VirusModel.Virus v){
        float x=VirusModel.clamp(m.shipX,22f,VirusModel.W-22f);
        float sign=x<=VirusModel.W/2?1f:-1f;
        // Adjacent lanes always leave a true ship-width passage. Freeze coordinates
        // for both damage and paint, even if the pilot or carrier changes direction.
        for(int i=0;i<pattern;i++)lanes[i]=VirusModel.clamp(x+sign*78f*i,16f,VirusModel.W-16f);
        originY=v.y+v.r;
        state=WINDUP;
        duration=v.type==VirusModel.BOSS?1.55f:pattern==1?1.50f:1.40f;
        clock=duration;
        // Shield absorption doesn't count. An actual hull hit or a field jammer
        // breaks the cast without having to kill the entire carrier.
        armor=armorMax=Math.max(3,(int)Math.ceil(v.maxHp*(v.type==VirusModel.BOSS?.052:.34)));
        m.warningSerial++;
        m.dodgeWarningSerial++;
    }

    float halfWidth(){return pattern==1?17:pattern==2?15:13;}

    boolean hits(float x,float y,float shipRadius){
        // Circle vs. rectangle, including the two corners at the start of each lane.
        float dy=Math.max(0f,originY-y);
        for(int i=0;i<pattern;i++){
            float dx=Math.max(0f,Math.abs(x-lanes[i])-halfWidth());
            if(dx*dx+dy*dy<shipRadius*shipRadius)return true;
        }
        return false;
    }

    void damage(VirusModel m,VirusModel.Virus v,int amount){
        if(state!=WINDUP||amount<=0)return;
        armor=Math.max(0,armor-amount);
        if(armor==0||v.hp<=0)interrupt(m,v);
    }

    private void interrupt(VirusModel m,VirusModel.Virus v){
        state=BROKEN;clock=1.15f;armor=0;
        // An intentional intercept jams the local formation and buys an escape lane;
        // it does not silently grant invulnerability or deal unbudgeted HP damage.
        for(VirusModel.Virus ally:m.viruses){
            float dx=ally.x-v.x,dy=ally.y-v.y;
            if(dx*dx+dy*dy>105f*105f)continue;
            ally.slow=Math.max(ally.slow,1.35f);
            VirusRoleCombat.jam(ally,1.35f);
        }
        m.effect(VirusModel.FX_RING,v.x,v.y,155,.44f,TEAL);
        m.explode(v.x,v.y,TEAL,18);
    }

    void tick(VirusModel m,VirusModel.Virus v,float dt){
        if(state==READY){
            if(pattern==0||v.type==VirusModel.BOSS||!eligible(v))return;
            readyAge+=dt;
            if(readyAge>=.30f&&clearToCast(m))begin(m,v);
        }else if(state==WINDUP){
            if(v.tactics.jam>0){interrupt(m,v);return;}
            if(v.y-v.r>VirusModel.H||v.y+v.r<42){state=SPENT;clock=0;return;}
            clock-=dt;
            if(clock>0)return;
            state=STRIKE;clock=.22f;
            // One hit on the signal, never a repeated hit as the cosmetic beam fades.
            if(hits(m.shipX,m.shipY,VirusModel.SHIP_R))m.takeHit(VirusModel.DAMAGE_GATE);
        }else if(state==STRIKE||state==BROKEN){
            clock-=dt;
            if(clock<=0){state=SPENT;clock=0;}
        }
    }
}
