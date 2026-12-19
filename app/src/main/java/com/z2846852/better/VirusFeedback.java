package com.z2846852.better;

import android.view.HapticFeedbackConstants;

/** Choose one action-aligned feedback intent; never override Android touch feedback settings. */
final class VirusFeedback {
    static final int NONE=0,KILL=1,RELAY=2,BOSS=3,DODGE=4,DAMAGE=5,WIN=6,LOSS=7;
    private VirusFeedback(){}
    static int combat(boolean damage,boolean dodge,boolean boss,boolean relay,boolean kill){
        return damage?DAMAGE:dodge?DODGE:boss?BOSS:relay?RELAY:kill?KILL:NONE;
    }
    static int androidFeedback(int event,int sdk){
        switch(event){
            case LOSS: case DAMAGE: return sdk>=30?HapticFeedbackConstants.REJECT:HapticFeedbackConstants.LONG_PRESS;
            case WIN: return sdk>=30?HapticFeedbackConstants.CONFIRM:HapticFeedbackConstants.VIRTUAL_KEY;
            case DODGE: return HapticFeedbackConstants.CONTEXT_CLICK;
            case BOSS: case RELAY: return HapticFeedbackConstants.VIRTUAL_KEY;
            case KILL: return HapticFeedbackConstants.CLOCK_TICK;
            default: return -1;
        }
    }
}
