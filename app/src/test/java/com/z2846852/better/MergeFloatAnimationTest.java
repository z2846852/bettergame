package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class MergeFloatAnimationTest {
    @Test public void textMovesUpAndFadesGradually(){
        assertEquals(1,MergeFloatAnimation.alpha(0),0);
        assertEquals(1,MergeFloatAnimation.alpha(.20f),.01);
        assertTrue(MergeFloatAnimation.alpha(.75f)>.35f);
        assertEquals(0,MergeFloatAnimation.alpha(1.35f),0);
        assertEquals(0,MergeFloatAnimation.offset(0,80),0);
        assertTrue(MergeFloatAnimation.offset(.40f,80)<-30);
        assertEquals(-80,MergeFloatAnimation.offset(1.35f,80),.0001);
    }
}
