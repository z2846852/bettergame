package com.z2846852.better;

/**
 * A danger line must be occupied continuously for five simulated seconds
 * before a loss. Intermittent crowding resets the clock immediately.
 * Time advances only while the 2D game itself is simulating (not paused).
 */
public final class MergeDangerTimer {
    public static final float LIMIT_SECONDS=5.0f;
    private float occupiedSeconds;
    public void update(boolean occupied,float dt){
        if(!occupied){occupiedSeconds=0;return;}
        if(!Float.isFinite(dt)||dt<=0)return;
        occupiedSeconds=Math.min(LIMIT_SECONDS,occupiedSeconds+dt);
    }
    public boolean expired(){return occupiedSeconds>=LIMIT_SECONDS;}
    public float elapsed(){return occupiedSeconds;}
    public float remaining(){return Math.max(0,LIMIT_SECONDS-occupiedSeconds);}
    public void reset(){occupiedSeconds=0;}
}
