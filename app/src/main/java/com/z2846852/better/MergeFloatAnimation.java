package com.z2846852.better;

/** Slides upward and fades, like an upward-disappear presentation animation. */
public final class MergeFloatAnimation {
    public static final float LENGTH=1.35f;
    private MergeFloatAnimation(){}
    public static float alpha(float elapsed){
        float t=clamp(elapsed/LENGTH);
        if(t<.20f)return 1;
        float f=(t-.20f)/.80f;
        return 1-f*f*(3-2*f);
    }
    public static float offset(float elapsed,float travel){
        float t=clamp(elapsed/LENGTH);
        // Ease-out cubic: fast upward start, gentle tail and final fade.
        return -travel*(1-(float)Math.pow(1-t,3));
    }
    public static float scale(float elapsed){
        float t=clamp(elapsed/.20f);
        return 0.83f+0.17f*(1-(1-t)*(1-t));
    }
    private static float clamp(float t){return Math.max(0,Math.min(1,t));}
}
