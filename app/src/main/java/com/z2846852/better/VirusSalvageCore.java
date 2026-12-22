package com.z2846852.better;

import java.util.ArrayList;

/** A single field core: tap for a local blast, or physically intercept it for a barrier. */
final class VirusSalvageCore {
    static final float BLAST_RADIUS=88f, PICKUP_RADIUS=22f, TAP_RADIUS=28f, LIFE=8f;
    static final int NONE=0, BLAST=1, GUARD=2;
    boolean active;
    int serial, blastSerial, guardSerial, lastResult, lastCount;
    float x,y,age,feedback,dx,originX,originY;
    private int nextKill;
    private float nextTime;
    private boolean pickupArmed;

    void reset(){
        active=pickupArmed=false;
        serial=blastSerial=guardSerial=lastResult=lastCount=0;
        x=y=age=feedback=nextTime=dx=originX=originY=0;
        nextKill=1;
    }

    void onBreak(VirusModel m,VirusModel.Virus v){
        if(!m.rebuilt||active||m.state!=VirusModel.RUNNING||m.kills<nextKill||m.time<nextTime
                ||v.type==VirusModel.BOSS||m.viruses.isEmpty()&&m.spawned>=m.total)return;
        // Lasting objects originate at a visible break and never fall onto controls.
        serial++;active=true;age=0;feedback=0;lastResult=NONE;
        originX=x=VirusModel.clamp(v.x,24,336);
        originY=y=VirusModel.clamp(v.y,62,550);
        dx=(serial%2==0?1f:-1f)*13f;
        pickupArmed=!inside(m.shipX,m.shipY,PICKUP_RADIUS+8);
    }

    void step(VirusModel m,float dt){
        if(!(dt>0))return;
        feedback=Math.max(0,feedback-dt);
        if(!active)return;
        age+=dt;
        x=VirusModel.clamp(originX+dx*(float)Math.sin(age*1.25),24,336);
        y=Math.min(573,originY+age*26f);
        if(age>=LIFE){consume(m);return;}
        if(!inside(m.shipX,m.shipY,PICKUP_RADIUS+8))pickupArmed=true;
        // No insta-collection underneath the ship: leave then return to claim it.
        if(age<.36f||!pickupArmed||!inside(m.shipX,m.shipY,PICKUP_RADIUS))return;
        consume(m);
        lastResult=GUARD;guardSerial++;feedback=1.2f;
        boolean repaired=m.shields<Math.max(1,m.maxShields);
        if(repaired)m.shields++;
        m.invulnerable=Math.max(m.invulnerable,repaired?1.0f:3.0f);
        lastCount=repaired?1:0;
        m.effect(VirusModel.FX_SHIELD,m.shipX,m.shipY,116,.58f,0xff77f3cd);
        m.effect(VirusModel.FX_RING,m.shipX,m.shipY,128,.5f,0xff77f3cd);
    }

    private boolean inside(float px,float py,float radius){
        float distanceX=px-x,distanceY=py-y;
        return distanceX*distanceX+distanceY*distanceY<=radius*radius;
    }
    boolean accepts(float px,float py){return active&&inside(px,py,TAP_RADIUS);}
    boolean inRange(VirusModel.Virus v){
        return v.y+v.r>=44&&VirusModel.overlap(x,y,BLAST_RADIUS,v.x,v.y,v.r*.7f);
    }
    boolean detonate(VirusModel m,int armedSerial){
        if(!m.rebuilt||m.state!=VirusModel.RUNNING||!active||serial!=armedSerial)return false;
        consume(m);lastResult=BLAST;blastSerial++;feedback=1.15f;lastCount=0;
        m.effect(VirusModel.FX_BLAST,x,y,BLAST_RADIUS*2,.58f,0xffffbc6f);
        m.effect(VirusModel.FX_RING,x,y,BLAST_RADIUS*2,.48f,0xffffe5a0);
        m.explode(x,y,0xffffbc6f,30);
        // Snapshot before hits: a split child must not get hit again by its parent's blast.
        ArrayList<VirusModel.Virus> targets=new ArrayList<>();
        for(VirusModel.Virus v:m.viruses)if(inRange(v))targets.add(v);
        for(VirusModel.Virus v:targets){
            int i=m.viruses.indexOf(v);
            if(i<0)continue;
            int hp=v.hp, shield=v.shield;
            int weight=v.type==VirusModel.BOSS?12:38;
            int damage=Math.max(m.scaled(m.mainShotDamage())*2,(int)((long)v.maxHp*weight/100));
            m.hit(i,Math.max(1,damage));
            if(v.hp<hp||v.shield<shield)lastCount++;
        }
        return true;
    }
    private void consume(VirusModel m){
        active=false;pickupArmed=false;
        nextKill=m.kills+4;nextTime=m.time+5f;
    }
}
