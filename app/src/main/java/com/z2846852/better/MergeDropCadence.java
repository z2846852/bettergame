package com.z2846852.better;

/** Simulation-clock-driven repeat while the finger is held.
 * Quick taps fire exactly one ball on release; a long press starts after
 * 270ms then continues at 120ms intervals. Pause does not accumulate time.
 */
public final class MergeDropCadence {
    private static final float FIRST=.27f, INTERVAL=.12f;
    private boolean held,repeated;
    private float elapsed,next;
    public void press(){held=true;repeated=false;elapsed=0;next=FIRST;}
    public int step(float dt){
        if(!held||dt<=0||!Float.isFinite(dt))return 0;
        elapsed+=dt;
        int count=0;
        while(elapsed+1e-5f>=next&&count<12){
            count++;repeated=true;next+=INTERVAL;
        }
        return count;
    }
    public int release(){
        int result=held&&!repeated?1:0;
        cancel();return result;
    }
    public void cancel(){held=false;repeated=false;elapsed=0;next=FIRST;}
}
