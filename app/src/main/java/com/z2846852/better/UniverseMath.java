package com.z2846852.better;

/** Infinite-looking nested universes: each level's children are rendered
 * alongside its parent, so crossing a 3-octave boundary is continuous.
 * This is procedural LOD illusion, not infinite geometry in memory. */
public final class UniverseMath {
    public static final double OCTAVES=3.0;
    private UniverseMath(){}
    public static long level(double octaves){return (long)Math.floor(octaves/OCTAVES);}
    public static double fraction(double octaves){
        double n=octaves/OCTAVES;
        return n-Math.floor(n);
    }
    public static double scale(double octaves){return Math.pow(2,OCTAVES*fraction(octaves));}
    public static double shellScale(double octaves,int ahead){
        return scale(octaves)/Math.pow(2,OCTAVES*ahead);
    }
    /**
     * Continuous absolute-level scale. Unlike scale(), this does not reset
     * at the 3-octave LOD boundary: the same star moves smoothly under zoom.
     */
    public static double absoluteScale(double zoom,long level){
        return Math.pow(2,Math.max(-40,Math.min(40,zoom-OCTAVES*level)));
    }
    private static double smooth(double a,double b,double x){
        double t=Math.max(0,Math.min(1,(x-a)/(b-a)));
        return t*t*(3-2*t);
    }
    /** Fade populations in/out before they are introduced/removed from
     * the nearby window; zero alpha exactly at outer iteration boundaries.
     */
    public static double visibility(double zoom,long level){
        double delta=zoom/OCTAVES-level;
        return smooth(-1.25,-.15,delta)*(1-smooth(1.20,2.35,delta));
    }
    /**
     * Infinite-dive is a VISUAL illusion, not a physical metric. Saturating
     * coordinates guarantee that zooming IN never ejects the entire scene.
     * Unlike modulo LOD geometry, this mapping is continuous in zoom for
     * each persistent (level, index) object.
     */
    public static double displayCoordinate(double zoom,long level,int index,int axis){
        double normalized=sample(level,index,axis)*2.0-1.0;
        double scale=absoluteScale(zoom,level);
        double span=axis==1?2.3:4.0;
        return span*Math.tanh(normalized*scale*.83);
    }
    public static double displayRadius(double zoom,long level,int index){
        double scale=absoluteScale(zoom,level);
        double detail=sample(level,index,3);
        return .052+(.068+.09*detail)*Math.sqrt(Math.min(9.0,scale));
    }
    public static double sample(long level,int index,int axis){
        long z=level*0x9E3779B97F4A7C15L+(index+127L)*0xBF58476D1CE4E5B9L+axis*0x94D049BB133111EBL;
        z=(z^(z>>>30))*0xBF58476D1CE4E5B9L;
        z=(z^(z>>>27))*0x94D049BB133111EBL;
        z^=z>>>31;
        return (z>>>11)*0x1.0p-53;
    }
    public static String levelName(long depth){
        String[] layers={"星系团","恒星群",
                "行星系","微观结构",
                "嵌套宇宙"};
        int k=(int)Math.floorMod(depth,layers.length);return layers[k];
    }
}
