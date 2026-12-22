package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class VirusBattleGrooveTest {
    @Test public void musicRespondsToLiveCombatAndFallsSilentBetweenWaves(){
        assertEquals(VirusBattleGroove.QUIET,VirusBattleGroove.mood(false,true,false,8));
        assertEquals(VirusBattleGroove.ADVANCE,VirusBattleGroove.mood(true,false,false,2));
        assertEquals(VirusBattleGroove.FLOW,VirusBattleGroove.mood(true,false,false,3));
        assertEquals(VirusBattleGroove.FLOW,VirusBattleGroove.mood(true,true,false,0));
        // A lingering hazard matters even when its shooter is gone.
        assertEquals(VirusBattleGroove.PERIL,VirusBattleGroove.mood(false,false,true,0));
    }
    @Test public void oneHitPerSlotNoCatchupBurstAndCorrectLoopBoundary(){
        VirusBattleGroove g=new VirusBattleGroove(); int p=VirusBattleGroove.PERIL;
        assertEquals(VirusBattleGroove.TOM,g.sample(0,120,4,p));
        assertEquals(VirusBattleGroove.REST,g.sample(22,120,4,p));
        assertEquals(VirusBattleGroove.CLICK,g.sample(252,120,4,p));
        assertEquals(VirusBattleGroove.REST,g.sample(740,120,4,p));
        assertEquals(VirusBattleGroove.TOM,g.sample(1005,120,4,p));
        assertEquals(VirusBattleGroove.REST,g.sample(1999,120,4,p));
        assertEquals(VirusBattleGroove.TOM,g.sample(0,120,4,p));
    }
    @Test public void originalOddMeterBossUsesItsOwnBarAndNoLateOnSeek(){
        VirusBattleGroove g=new VirusBattleGroove();
        assertEquals(5,VirusScoreCatalog.bossMeter(1));assertEquals(119,VirusScoreCatalog.bossTempo(1));
        assertEquals(4,VirusReuseAudioCatalog.bossMeter(1));assertEquals(126,VirusReuseAudioCatalog.bossTempo(1));
        assertEquals(VirusBattleGroove.REST,g.sample(2130,120,5,VirusBattleGroove.ADVANCE));
        assertEquals(VirusBattleGroove.KICK,g.sample(2504,120,5,VirusBattleGroove.ADVANCE));
        assertEquals(VirusBattleGroove.REST,g.sample(2752,120,5,VirusBattleGroove.QUIET));
        assertEquals(131,VirusReuseAudioCatalog.sectorTempo(0,2));
        assertEquals(6,VirusReuseAudioCatalog.sectorMeter(2));
    }
    @Test public void successfulActionsAreDistinctButDangerWinsAndPanNeverMutesFarEar(){
        assertEquals(VirusFeedback.DODGE,VirusFeedback.combatPhrase(false,true,true,true,false,true,true,true));
        assertEquals(VirusFeedback.CORE_BLAST,VirusFeedback.combatPhrase(false,false,false,true,false,false,false,true));
        assertEquals(0,VirusFeedback.echoDelay(VirusFeedback.KILL));
        assertTrue(VirusFeedback.echoDelay(VirusFeedback.COUNTER)>0);
        assertNotEquals(VirusFeedback.androidFeedback(VirusFeedback.CORE_GUARD,30),VirusFeedback.androidFeedback(VirusFeedback.CORE_BLAST,30));
        for(float x:new float[]{-70,0,180,360,470}){
            float pan=VirusBattleGroove.pan(x,360);
            assertTrue(VirusBattleGroove.ear(pan,true)>=.42f&&VirusBattleGroove.ear(pan,false)>=.42f);
            if(x>180)assertTrue(VirusBattleGroove.ear(pan,true)>VirusBattleGroove.ear(pan,false));
            if(x<180)assertTrue(VirusBattleGroove.ear(pan,false)>VirusBattleGroove.ear(pan,true));
        }
    }
}
