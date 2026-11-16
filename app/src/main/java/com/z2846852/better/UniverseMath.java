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
    public static double sample(long level,int index,int axis){
        long z=level*0x9E3779B97F4A7C15L+(index+127L)*0xBF58476D1CE4E5B9L+axis*0x94D049BB133111EBL;
        z=(z^(z>>>30))*0xBF58476D1CE4E5B9L;
        z=(z^(z>>>27))*0x94D049BB133111EBL;
        z^=z>>>31;
        return (z>>>11)*0x1.0p-53;
    }
    public static String levelName(long depth){
        String[] layers={"星系团 · Galaxy Clusters","恒星群 · Stellar Field",
                "行星系 · Planetary System","微观结构 · Molecular Space",
                "平行宇宙 · Nested Cosmos"};
        int k=(int)Math.floorMod(depth,layers.length);return layers[k];
    }
}
