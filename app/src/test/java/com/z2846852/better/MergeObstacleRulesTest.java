package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public final class MergeObstacleRulesTest {
    @Test public void looseBallsCanCombineWithMountedOne(){
        assertTrue(MergeObstacleRules.canCombine(8,8,true,false));
        assertTrue(MergeObstacleRules.canCombine(8,8,false,true));
        assertFalse(MergeObstacleRules.canCombine(8,4,true,false));
        assertFalse(MergeObstacleRules.canCombine(8,8,true,true));
        assertFalse(MergeObstacleRules.canCombine(1024,1024,true,false));
    }
    @Test public void anchoredParticipantIsAlwaysSurvivor(){
        assertTrue(MergeObstacleRules.keepFirst(true,false));
        assertFalse(MergeObstacleRules.keepFirst(false,true));
        assertTrue(MergeObstacleRules.keepFirst(false,false));
    }
}
