package com.z2846852.better;

/** Deterministic tile-level collision and goal logic; no Android dependencies. */
public final class MazeModel {
    public static final String[] LEVEL={
            "#########",
            "#S..#...#",
            "#.#.#.#.#",
            "#.#...#.#",
            "#.#####.#",
            "#.....#.#",
            "###.#.#.#",
            "#...#..G#",
            "#########"
    };
    private MazeModel(){}
    public static int width(){return LEVEL[0].length();}
    public static int height(){return LEVEL.length;}
    public static boolean wall(int col,int row){
        return row<0||row>=height()||col<0||col>=width()||LEVEL[row].charAt(col)=='#';
    }
    public static boolean canStand(double x,double z,double radius){
        return !wall((int)Math.floor(x-radius),(int)Math.floor(z-radius))
                &&!wall((int)Math.floor(x+radius),(int)Math.floor(z-radius))
                &&!wall((int)Math.floor(x-radius),(int)Math.floor(z+radius))
                &&!wall((int)Math.floor(x+radius),(int)Math.floor(z+radius));
    }
    public static boolean reachedExit(double x,double z){
        return (int)Math.floor(x)==7 && (int)Math.floor(z)==7;
    }
    public static int[] start(){return new int[]{1,1};}
}
