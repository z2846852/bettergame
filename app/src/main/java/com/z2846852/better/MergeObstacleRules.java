package com.z2846852.better;

/** Numeric-ball obstacle logic, separately testable from Android Canvas. */
public final class MergeObstacleRules {
    private MergeObstacleRules(){}
    /**
     * Two bracket-mounted balls cannot merge with each other, because their
     * positions are independently fixed to different slots.
     * A loose ball can merge with one mounted ball; mounted ball survives.
     */
    public static boolean canCombine(int a,int b,boolean aFixed,boolean bFixed){
        return MergeRules.canMerge(a,b)&&!(aFixed&&bFixed);
    }
    public static boolean keepFirst(boolean aFixed,boolean bFixed){
        // Keep the fixed participant when exactly one is mounted.
        return !bFixed||aFixed;
    }
}
