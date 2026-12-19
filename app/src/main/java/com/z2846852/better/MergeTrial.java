package com.z2846852.better;

/** Optional fixed-deck challenges; no clock runs while classic mode or the UI is paused. */
final class MergeTrial {
    static final int CLASSIC=0, OPEN=1, STACK=2, SPARSE=3;
    static final int ACTIVE=0, SETTLING=1, WON=2, MISSED=3;
    private static final String[] LABEL={"经典","四角开场","层层叠高","大球留位"};
    private static final int[][] START={
            {},{8,16,8,16},{16,32,16,8},{32,64,16,16}
    };
    private static final int[][] DECK={
            {},
            {8,8,16,8,4,16,16,8,4,8,16,8,4,16},
            {8,16,8,32,16,16,32,8,4,16,8,32,16,8,4,16,16,32},
            {16,32,16,8,64,16,32,16,8,16,32,64,16,8,32,16,16,8,32,16}
    };
    private static final int[] TARGET={0,64,128,256};
    private static final float MAX_SETTLE=4.2f, MIN_SETTLE=1.35f, QUIET_REQUIRED=.5f;

    int mode,phase,used;
    private int[] deck=new int[0];
    private boolean swapped;
    private float settling,quiet;

    void reset(int mode){
        this.mode=mode>=OPEN&&mode<=SPARSE?mode:CLASSIC;
        deck=DECK[this.mode].clone();phase=ACTIVE;used=0;
        swapped=false;settling=quiet=0;
    }
    static String name(int mode){return LABEL[mode];}
    static int budget(int mode){return DECK[mode].length;}
    static int objective(int mode){return TARGET[mode];}
    boolean enabled(){return mode!=CLASSIC;}
    boolean canDrop(){return enabled()&&phase==ACTIVE&&used<deck.length;}
    int current(){return canDrop()?deck[used]:0;}
    int queued(){return canDrop()&&used+1<deck.length?deck[used+1]:0;}
    boolean swapUsed(){return swapped;}
    boolean canSwap(){return !swapped&&queued()>0&&current()!=queued();}
    boolean swap(){
        if(!canSwap())return false;
        int previous=deck[used];deck[used]=deck[used+1];deck[used+1]=previous;
        swapped=true;return true;
    }
    int[] starts(){return START[mode].clone();}
    boolean consume(){
        if(!canDrop())return false;
        used++;
        if(used==deck.length)phase=SETTLING;
        return true;
    }
    void tick(int highest,boolean ballsQuiet,float dt){
        if(!enabled()||phase==WON||phase==MISSED)return;
        if(highest>=TARGET[mode]){phase=WON;return;}
        if(phase!=SETTLING)return;
        settling+=Math.max(0,dt);
        quiet=ballsQuiet?quiet+Math.max(0,dt):0;
        if(settling>=MAX_SETTLE||(settling>=MIN_SETTLE&&quiet>=QUIET_REQUIRED))phase=MISSED;
    }
    void danger(){if(enabled()&&phase!=WON)phase=MISSED;}
    boolean finished(){return enabled()&&(phase==WON||phase==MISSED);}
}
