package com.z2846852.better;

public final class MergeSpecialRules {
    private MergeSpecialRules(){}
    public static boolean neutralizes(int a,int b,boolean aMounted,boolean bMounted){
        return (a==0&&b==1024&&!bMounted)||
               (b==0&&a==1024&&!aMounted);
    }
    public static boolean isRackComplete(int[] values){
        if(values==null||values.length!=6)return false;
        for(int v:values)if(v!=1024)return false;
        return true;
    }
}
