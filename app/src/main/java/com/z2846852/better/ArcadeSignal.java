package com.z2846852.better;

/**
 * Deterministic announced attack rail. Uses normalized horizontal coordinates;
 * the renderer and hit test both consume the same rail boundaries.
 */
final class ArcadeSignal {
    static final int NONE=0, TELL=1, DODGED=2, HIT=3, BROKEN=4;
    static final int TRACK=1, FORK=2, BOSS=3;
    static final float TELL_SECONDS=1.48f, RESULT_SECONDS=.72f;
    int phase, kind, wave=1, lastResult, count, serial;
    float left, right, forkLeft, forkRight, remaining, until=3.2f;
    boolean bossSeen;

    void reset(){
        phase=kind=lastResult=count=serial=0;
        wave=1; remaining=0; until=3.2f; bossSeen=false;
    }
    private void plan(float x,boolean boss){
        count++; serial++;
        kind=boss ? BOSS : wave%2==0 ? FORK : TRACK;
        if(kind==FORK){
            left=.015f; right=.355f; forkLeft=.645f; forkRight=.985f;
        }else{
            float radius=kind==BOSS?.245f:.18f;
            float center=Math.max(radius+.025f,Math.min(1-radius-.025f,x));
            left=center-radius; right=center+radius; forkLeft=forkRight=0;
        }
        phase=TELL; remaining=TELL_SECONDS; lastResult=NONE;
    }
    int step(float dt,int currentWave,boolean boss,float shipX,float halfWidth){
        if(dt<=0 || !Float.isFinite(dt))return NONE;
        if(currentWave!=wave || boss!=bossSeen){
            wave=currentWave; bossSeen=boss; phase=NONE;
            lastResult=NONE; until=boss?1.35f:2.95f;
        }
        if(phase==TELL){
            remaining=Math.max(0,remaining-dt); if(remaining>0)return NONE;
            boolean threatened=overlap(shipX,halfWidth,left,right)
                    || kind==FORK&&overlap(shipX,halfWidth,forkLeft,forkRight);
            return resolve(threatened?HIT:DODGED);
        }
        if(phase!=NONE){
            remaining=Math.max(0,remaining-dt);
            if(remaining==0){phase=NONE;until=boss?5.2f:7.1f;}
            return NONE;
        }
        if(currentWave%5==0 && !boss)return NONE;
        until-=dt;
        if(until>0)return NONE;
        plan(shipX,boss);
        return TELL;
    }
    int interrupt(){return phase==TELL?resolve(BROKEN):NONE;}
    int resolve(int event){
        phase=event;lastResult=event;remaining=RESULT_SECONDS;
        return event;
    }
    float progress(){return phase==TELL?Math.max(0,Math.min(1,remaining/TELL_SECONDS)):0;}
    private boolean overlap(float x,float margin,float left,float right){
        return x+margin>left && x-margin<right;
    }
}
