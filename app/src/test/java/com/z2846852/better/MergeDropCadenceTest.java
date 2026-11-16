package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public final class MergeDropCadenceTest {
    @Test public void rapidTapFiresOneWithoutHoldDelay(){
        MergeDropCadence c=new MergeDropCadence();
        for(int i=0;i<30;i++){
            c.press();assertEquals(0,c.step(.04f));
            assertEquals(1,c.release());
        }
    }
    @Test public void longPressRepeatsWithoutDuplicateRelease(){
        MergeDropCadence c=new MergeDropCadence();
        c.press();int drops=0;
        for(int i=0;i<120;i++)drops+=c.step(1f/120);
        assertTrue("One second should drop about seven balls",drops>=6&&drops<=8);
        assertEquals(0,c.release());
    }
    @Test public void cancelAndPauseDoNotEnqueueDrops(){
        MergeDropCadence c=new MergeDropCadence();
        c.press();assertEquals(0,c.step(.10f));
        c.cancel();assertEquals(0,c.release());
        c.press();assertEquals(0,c.step(-1));
        assertEquals(1,c.release());
    }
}
