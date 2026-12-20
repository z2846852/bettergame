package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

public final class VirusSupportProgressTest {
    private static VirusModel game(boolean rebuild,int level,int mode){
        VirusModel model=new VirusModel();model.rebuilt=rebuild;
        model.start(level,1,1,0,1);model.configure(mode,0,1,0,false);
        return model;
    }
    @Test public void rebuiltTwoWaveOpeningReflectsCompletedOpportunities() {
        VirusModel model=game(true,4,VirusBalance.NORMAL);model.relay.success=2;
        assertEquals("波次支援 2 / 2",new VirusRun(model).supportProgress());
    }
    @Test public void rebuiltFourWaveRunNeverShowsImpossibleFourOfThree() {
        int level=1;
        while(level<=150&&game(true,level,VirusBalance.NORMAL).supportWaveCount()!=4)level++;
        assertTrue(level<=150);
        VirusModel model=game(true,level,VirusBalance.NORMAL);model.relay.success=4;
        assertEquals("波次支援 4 / 4",new VirusRun(model).supportProgress());
    }
    @Test public void openingLessonsReserveAttentionForCombatNotOldRelay() {
        for(int level=1;level<=3;level++){
            VirusModel model=game(true,level,VirusBalance.NORMAL);
            assertEquals(0,model.supportWaveCount());
            for(int i=0;i<240;i++)model.step(1f/60f);
            assertTrue(model.isTacticalWave());
            assertEquals(0,model.relay.wave);
        }
    }
    @Test public void legacyAndEndlessTextStayStable() {
        VirusModel legacy=game(false,1,VirusBalance.NORMAL);legacy.relay.success=2;
        assertEquals("波次支援 2 / 3",new VirusRun(legacy).supportProgress());
        VirusModel endless=game(true,1,VirusBalance.ENDLESS);endless.relay.success=22;
        assertEquals("波次支援 22 次",new VirusRun(endless).supportProgress());
    }
}
