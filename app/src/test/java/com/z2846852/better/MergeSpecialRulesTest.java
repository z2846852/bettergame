package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class MergeSpecialRulesTest {
    @Test public void loose1024CanCancelNumberlessBall(){
        assertTrue(MergeSpecialRules.neutralizes(0,1024,false,false));
        assertTrue(MergeSpecialRules.neutralizes(1024,0,false,false));
        assertFalse(MergeSpecialRules.neutralizes(0,512,false,false));
        assertFalse(MergeSpecialRules.neutralizes(0,1024,false,true));
    }
    @Test public void allSixMounted1024sClearTheRack(){
        assertFalse(MergeSpecialRules.isRackComplete(new int[]{1024,1024,1024,1024,1024,512}));
        assertTrue(MergeSpecialRules.isRackComplete(new int[]{1024,1024,1024,1024,1024,1024}));
        assertFalse(MergeSpecialRules.isRackComplete(new int[]{1024,1024}));
    }
}
