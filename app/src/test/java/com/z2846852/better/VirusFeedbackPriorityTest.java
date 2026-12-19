package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public final class VirusFeedbackPriorityTest {
    @Test public void twoEligibleWeaponsRotateRatherThanPrivilegingTheLowerId(){
        int eligible=(1<<VirusModel.SPREAD)|(1<<VirusModel.MISSILE);
        assertEquals(VirusModel.SPREAD,VirusAudioRules.nextWeapon(eligible,0));
        assertEquals(VirusModel.MISSILE,VirusAudioRules.nextWeapon(eligible,VirusModel.SPREAD));
        assertEquals(VirusModel.SPREAD,VirusAudioRules.nextWeapon(eligible,VirusModel.MISSILE));
        assertEquals(0,VirusAudioRules.nextWeapon(0,VirusModel.MISSILE));
    }
    @Test public void defenceAndWarningOverrideAllRoutineRumbles(){
        assertEquals(VirusFeedback.DAMAGE,VirusFeedback.combat(true,true,true,true,true));
        assertEquals(VirusFeedback.DODGE,VirusFeedback.combat(false,true,true,true,true));
        assertEquals(VirusFeedback.BOSS,VirusFeedback.combat(false,false,true,true,true));
        for(int api:new int[]{24,29,30,35}){
            assertNotEquals(VirusFeedback.androidFeedback(VirusFeedback.WIN,api),VirusFeedback.androidFeedback(VirusFeedback.LOSS,api));
            assertNotEquals(VirusFeedback.androidFeedback(VirusFeedback.DODGE,api),VirusFeedback.androidFeedback(VirusFeedback.DAMAGE,api));
        }
    }
}
