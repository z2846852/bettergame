package com.z2846852.better;

/** Regular levels keep both the live pack and the original archive arenas in rotation. */
final class VirusReuseRotation {
    private VirusReuseRotation(){}

    static boolean liveArena(int level,int mode){
        return mode!=VirusBalance.NORMAL||level<=8||level%4!=0;
    }
}
