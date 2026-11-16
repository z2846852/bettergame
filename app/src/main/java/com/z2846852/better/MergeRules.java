package com.z2846852.better;

/** Pure game rules for 2,4,8,...,1024 merge balls. */
public final class MergeRules {
    private MergeRules() {}
    public static final int TARGET=1024;
    public static final int[] SPAWN={2,2,2,4,4,8,8,16};
    public static boolean canMerge(int a,int b){return a==b && a>0 && a<TARGET;}
    public static int merge(int a,int b){if(!canMerge(a,b))throw new IllegalArgumentException("not a matching pair");return a*2;}
    public static int scoreForMerge(int merged){return merged;}
    public static int highest(int a,int b){return Math.max(a,b);}
    public static double radiusScale(int value){
        if(value<2||Integer.bitCount(value)!=1)throw new IllegalArgumentException("value must be power of 2");
        return .76 + Math.log(value)/Math.log(2)*.195;
    }
}
