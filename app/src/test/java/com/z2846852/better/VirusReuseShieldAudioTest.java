package com.z2846852.better;

import static org.junit.Assert.*;
import org.junit.Test;

public class VirusReuseShieldAudioTest {
    @Test public void threeAcceptedShieldSkillPressesRouteThreeReusablePositiveCues(){
        VirusModel m=new VirusModel();
        m.start(1,1,1,VirusModel.NONE,1);
        assertEquals(-1,m.lastSkillKind);
        // Normal setup deliberately pauses defensive time until the first enemy enters.
        for(int tick=0;tick<600&&m.spawned==0;tick++)m.step(1f/120f);
        assertTrue(m.spawned>0);
        for(int i=0;i<3;i++){
            int before=m.skillSerial;
            m.skill(2);
            assertEquals(before+1,m.skillSerial);
            assertEquals(VirusAudio.SHIELD,VirusAudioRules.skillCue(m.lastSkillKind));
            assertEquals(0,m.shieldSerial);
            assertEquals(0,m.damageSerial);
            assertEquals("virus/reuse/audio/shield_"+(i+1)+".wav",
                    VirusReuseAudioCatalog.cue(VirusReuseAudioCatalog.cueIndex(5,i,0)));
            m.skill(2);
            assertEquals(before+1,m.skillSerial);
            for(int tick=0;tick<45;tick++)m.step(1f/120f);
        }
        m.skill(2);
        assertEquals(3,m.skillSerial);
    }

    @Test public void otherSkillsKeepTheirOriginalCue(){
        VirusModel m=new VirusModel();
        m.start(1,1,1,VirusModel.NONE,1);
        m.skill(0);
        assertEquals(VirusAudio.SKILL,VirusAudioRules.skillCue(m.lastSkillKind));
        m.skill(1);
        assertEquals(VirusAudio.SKILL,VirusAudioRules.skillCue(m.lastSkillKind));
        assertEquals(2,m.skillSerial);
    }
}
