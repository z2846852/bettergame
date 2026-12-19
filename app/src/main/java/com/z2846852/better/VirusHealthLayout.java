package com.z2846852.better;

/** Packs combat HP labels in arena space without changing enemy or collision state. */
final class VirusHealthLayout {
    private static final float LEFT=3, TOP=45, RIGHT=357, BOTTOM=598;
    private final float[] left, top, right, bottom;
    private int count;
    float x, baseline;
    boolean compact;

    VirusHealthLayout(int capacity){
        left=new float[capacity];top=new float[capacity];right=new float[capacity];bottom=new float[capacity];
    }

    void clear(){count=0;}

    boolean place(float cx,float cy,float r,float size,float measuredWidth){
        compact=false;
        // Prefer the original label. Only fan out if another HP label occupies it.
        float half=measuredWidth*.5f+2, ascent=size+2, descent=size*.28f+2;
        float base=cy+size*.32f;
        if(reserve(cx,base,half,ascent,descent))return true;
        float away=Math.max(r*.72f+4,size+6);
        if(reserve(cx,base-away,half,ascent,descent)||reserve(cx,base+away,half,ascent,descent)
                ||reserve(cx-away,base,half,ascent,descent)||reserve(cx+away,base,half,ascent,descent)
                ||reserve(cx-away*.8f,base-away*.72f,half,ascent,descent)
                ||reserve(cx+away*.8f,base-away*.72f,half,ascent,descent))return true;
        // When there isn't room for a number, a short bar retains a readable relative HP cue.
        compact=true;
        return reserve(cx,cy+r+6,9,3,3)||reserve(cx,cy-r-5,9,3,3);
    }

    private boolean reserve(float cx,float base,float half,float ascent,float descent){
        if(count>=left.length||base-ascent<TOP||base+descent>BOTTOM)return false;
        float center=Math.max(LEFT+half,Math.min(RIGHT-half,cx));
        float l=center-half,t=base-ascent,r=center+half,b=base+descent;
        for(int i=0;i<count;i++)if(l<right[i]&&r>left[i]&&t<bottom[i]&&b>top[i])return false;
        x=center;baseline=base;
        left[count]=l;top[count]=t;right[count]=r;bottom[count]=b;count++;
        return true;
    }
}
