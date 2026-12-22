package com.z2846852.better;

/** Adaptive percussion score. Clock is the current recording's position, not simulator or wall time.
 * Follows even the original five- and seven-beat bosses if the newer arrangement isn't available. */
final class VirusBattleGroove {
    static final int QUIET=0, ADVANCE=1, FLOW=2, PERIL=3;
    static final int KICK=0, RIM=1, SHAKE=2, TOM=3, CLICK=4, REST=-1;
    private int lastSlot=-1;
    void reset(){lastSlot=-1;}
    static int mood(boolean enemies,boolean powered,boolean risk,int chain){
        if(risk)return PERIL;
        if(!enemies)return QUIET;
        return powered||chain>=3?FLOW:ADVANCE;
    }
    int sample(int ms,int bpm,int meter,int mood){
        if(ms<0||bpm<=0||meter<2){reset();return REST;}
        long clock=(long)ms*bpm*2;
        int slot=(int)(clock/60000);
        if(slot==lastSlot)return REST;
        lastSlot=slot;
        // Joining/seeking halfway through a beat never rushes or plays late notes.
        if(clock%60000>Math.min(60000,64L*bpm*2))return REST;
        int bar=slot/(meter*2), at=slot%(meter*2), backbeat=meter/2*2;
        if(mood==ADVANCE)return at==0?KICK:at==backbeat&&bar%2==1?RIM:REST;
        if(mood==PERIL){
            if(at==0||at==backbeat)return TOM;
            if(at==1||at==backbeat+1)return CLICK;
            return REST;
        }
        if(mood==FLOW){
            if(at==0)return KICK;
            if(at==backbeat)return RIM;
            if((at&1)==1&&((at+bar)%4==1||at==meter*2-1))return SHAKE;
        }
        return REST;
    }
    static float gain(int voice){
        switch(voice){case TOM:return .86f;case KICK:return .83f;
            case RIM:return .76f;case SHAKE:return .49f;default:return .59f;}
    }
    static float pan(float x,float width){
        if(!(width>0)||Float.isNaN(x))return 0;
        return Math.max(-1,Math.min(1,2*x/width-1));
    }
    // Near ear stays at full gain; even at the edge the far ear retains the warning.
    static float ear(float pan,boolean right){
        return 1-.57f*Math.max(0,right?-pan:pan);
    }
}
