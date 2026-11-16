package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

/** Regression tests for rapid drop and sustained overflow semantics. */
public final class MergeDangerTimerTest {
    @Test public void shortOverflowMustNotEndGame(){
        MergeDangerTimer timer=new MergeDangerTimer();
        for(int i=0;i<480;i++)timer.update(true,1f/120f);
        assertFalse("Four seconds of sustained crowding must be playable",
                timer.expired());
        assertEquals(1f,timer.remaining(),.02f);
    }
    @Test public void exactlyFiveSecondsIsFailureThreshold(){
        MergeDangerTimer timer=new MergeDangerTimer();
        for(int i=0;i<600;i++)timer.update(true,1f/120f);
        assertTrue("Continuous overflow for five seconds must fail",
                timer.expired());
        assertEquals(0f,timer.remaining(),1e-5f);
    }
    @Test public void briefSafeIntervalCompletelyClearsDanger(){
        MergeDangerTimer timer=new MergeDangerTimer();
        for(int i=0;i<570;i++)timer.update(true,1f/120f);
        assertFalse(timer.expired());
        timer.update(false,1f/120f);
        assertEquals(0f,timer.elapsed(),0f);
        for(int i=0;i<570;i++)timer.update(true,1f/120f);
        assertFalse("Separated spikes do not add up to a loss",timer.expired());
    }
    @Test public void pauseAndInvalidTimeDoNotAccumulate(){
        MergeDangerTimer timer=new MergeDangerTimer();
        timer.update(true,-1);
        timer.update(true,0);
        timer.update(true,Float.NaN);
        assertEquals(0f,timer.elapsed(),0f);
        timer.update(true,1);
        timer.reset();
        assertFalse(timer.expired());
        assertEquals(5f,timer.remaining(),0f);
    }
}
