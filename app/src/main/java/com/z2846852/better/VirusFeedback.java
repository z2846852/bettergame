package com.z2846852.better;

import android.view.HapticFeedbackConstants;

/** Choose one action-aligned feedback intent; never override Android touch feedback settings. */
final class VirusFeedback {
    static final int NONE=0,KILL=1,RELAY=2,BOSS=3,DODGE=4,DAMAGE=5,WIN=6,LOSS=7,COUNTER=8,CORE_BLAST=9,CORE_GUARD=10;
    private VirusFeedback(){}
    static int combat(boolean damage,boolean dodge,boolean boss,boolean relay,boolean kill){
        return damage?DAMAGE:dodge?DODGE:boss?BOSS:relay?RELAY:kill?KILL:NONE;
    }
    // Danger always wins a shared frame. A successful read of the field feels different
    // from a mere warning; reserve a doublet for earned actions, not every kill.
    static int combatPhrase(boolean damage,boolean dodge,boolean counter,boolean blast,boolean guard,
                            boolean boss,boolean relay,boolean kill){
        if(damage||dodge)return combat(damage,dodge,false,false,false);
        return counter?COUNTER:blast?CORE_BLAST:guard?CORE_GUARD:combat(false,false,boss,relay,kill);
    }
    static int echoDelay(int event){
        return event==COUNTER?64:event==CORE_BLAST?85:event==CORE_GUARD?95:0;
    }
    static int echo(int event,int sdk){
        return event==CORE_GUARD&&sdk>=30?HapticFeedbackConstants.CONFIRM:HapticFeedbackConstants.CLOCK_TICK;
    }
    static int androidFeedback(int event,int sdk){
        switch(event){
            case CORE_BLAST: return HapticFeedbackConstants.LONG_PRESS;
            case CORE_GUARD: return HapticFeedbackConstants.CLOCK_TICK;
            case COUNTER: return sdk>=30?HapticFeedbackConstants.GESTURE_END:HapticFeedbackConstants.VIRTUAL_KEY;
            case LOSS: case DAMAGE: return sdk>=30?HapticFeedbackConstants.REJECT:HapticFeedbackConstants.LONG_PRESS;
            case WIN: return sdk>=30?HapticFeedbackConstants.CONFIRM:HapticFeedbackConstants.VIRTUAL_KEY;
            case DODGE: return HapticFeedbackConstants.CONTEXT_CLICK;
            case BOSS: case RELAY: return HapticFeedbackConstants.VIRTUAL_KEY;
            case KILL: return HapticFeedbackConstants.CLOCK_TICK;
            default: return -1;
        }
    }
}
