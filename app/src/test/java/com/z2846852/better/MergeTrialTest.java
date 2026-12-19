package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class MergeTrialTest {
    @Test public void classicNeverInsertsChallengeDeckOrCompletes(){
        MergeTrial t=new MergeTrial();t.reset(MergeTrial.CLASSIC);
        assertFalse(t.enabled());assertFalse(t.consume());assertFalse(t.swap());
        t.tick(4096,true,10);
        assertFalse(t.finished());assertEquals(0,t.starts().length);
    }
    @Test public void deterministicRetryAndMeaningfulSwapDoesNotConsumeADrop(){
        MergeTrial t=new MergeTrial();t.reset(MergeTrial.STACK);
        int a=t.current(),b=t.queued();assertNotEquals(a,b);
        assertTrue(t.swap());assertEquals(b,t.current());assertEquals(a,t.queued());
        assertEquals(0,t.used);assertFalse(t.swap());
        assertTrue(t.consume());assertEquals(a,t.current());
        t.reset(MergeTrial.STACK);
        assertEquals(a,t.current());assertEquals(b,t.queued());assertFalse(t.swapUsed());
        t.reset(MergeTrial.OPEN);assertFalse(t.swap());assertFalse(t.swapUsed());
    }
    @Test public void closingStillAllowsTheLastBallToWinDuringSettlement(){
        MergeTrial t=new MergeTrial();t.reset(MergeTrial.STACK);
        while(t.consume()){}
        assertEquals(MergeTrial.budget(t.mode),t.used);
        assertEquals(MergeTrial.SETTLING,t.phase);assertFalse(t.canDrop());assertFalse(t.canSwap());
        t.tick(64,false,1.2f);assertFalse(t.finished());
        t.tick(128,false,.8f);assertEquals(MergeTrial.WON,t.phase);
        t.danger();assertEquals(MergeTrial.WON,t.phase);
    }
    @Test public void exhaustedDeckCanLoseAndDoesNotMutateOtherDecks(){
        MergeTrial t=new MergeTrial();t.reset(MergeTrial.OPEN);int count=0;
        while(t.consume())count++;
        assertEquals(MergeTrial.budget(MergeTrial.OPEN),count);
        t.tick(16,true,1.2f); assertFalse(t.finished());
        t.tick(16,false,.5f);assertFalse(t.finished());
        t.tick(16,true,.6f);assertEquals(MergeTrial.MISSED,t.phase);
        t.reset(MergeTrial.SPARSE);t.danger();assertEquals(MergeTrial.MISSED,t.phase);
    }
}
