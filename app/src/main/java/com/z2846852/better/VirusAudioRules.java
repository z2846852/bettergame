package com.z2846852.better;

/** One short cue per firing window; same-frame ties rotate without queuing old events. */
final class VirusAudioRules {
    private VirusAudioRules(){}
    static int skillCue(int kind){
        return kind==2?VirusAudio.SHIELD:VirusAudio.SKILL;
    }
    static int nextWeapon(int eligible, int previous){
        for(int offset=1;offset<=9;offset++){
            int candidate=(previous+offset-1)%9+1;
            if((eligible&(1<<candidate))!=0)return candidate;
        }
        return 0;
    }
}
