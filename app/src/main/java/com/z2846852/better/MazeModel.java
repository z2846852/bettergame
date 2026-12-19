package com.z2846852.better;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Random;

/** Deterministic solvable 15x15 liminal backrooms maze, with reproducible exits.
 *  Odd-grid DFS carves a connected corridor tree and extra loops. */
public final class MazeModel {
    public static final int SIZE=15;
    private static final boolean[][] WALLS=create(4157);
    private MazeModel(){}
    static boolean[][] create(long seed){
        boolean[][] map=new boolean[SIZE][SIZE];
        for(int y=0;y<SIZE;y++)for(int x=0;x<SIZE;x++)map[y][x]=true;
        Random rng=new Random(seed);
        int[] sx=new int[SIZE*SIZE],sy=new int[SIZE*SIZE];int top=0;
        sx[top]=1;sy[top]=1;map[1][1]=false;
        while(top>=0){
            int x=sx[top],y=sy[top];
            int[][] dirs={{2,0},{-2,0},{0,2},{0,-2}};
            for(int i=dirs.length-1;i>0;i--){int j=rng.nextInt(i+1);
                int[] t=dirs[i];dirs[i]=dirs[j];dirs[j]=t;}
            boolean carved=false;
            for(int[] d:dirs){
                int nx=x+d[0],ny=y+d[1];
                if(nx<1||ny<1||nx>=SIZE-1||ny>=SIZE-1||!map[ny][nx])continue;
                map[y+d[1]/2][x+d[0]/2]=false;map[ny][nx]=false;
                top++;sx[top]=nx;sy[top]=ny;carved=true;break;
            }
            if(!carved)top--;
        }
        // Extra corridors create disorienting looped hallways.
        for(int i=0;i<5;i++){
            int x=2+rng.nextInt(SIZE-4),y=2+rng.nextInt(SIZE-4);
            if(map[y][x]&&((!map[y][x-1]&&!map[y][x+1])||
                    (!map[y-1][x]&&!map[y+1][x])))map[y][x]=false;
        }
        map[1][1]=map[SIZE-2][SIZE-2]=false;
        return map;
    }
    public static int width(){return SIZE;}
    public static int height(){return SIZE;}
    public static boolean wall(int col,int row){
        return wall(WALLS,col,row);
    }
    static boolean wall(boolean[][] walls,int col,int row){
        return col<0||row<0||col>=SIZE||row>=SIZE||walls[row][col];
    }
    public static boolean canStand(double x,double z,double r){
        return canStand(WALLS,x,z,r);
    }
    static boolean canStand(boolean[][] walls,double x,double z,double r){
        return !wall(walls,(int)Math.floor(x-r),(int)Math.floor(z-r)) &&
                !wall(walls,(int)Math.floor(x+r),(int)Math.floor(z-r)) &&
                !wall(walls,(int)Math.floor(x-r),(int)Math.floor(z+r)) &&
                !wall(walls,(int)Math.floor(x+r),(int)Math.floor(z+r));
    }
    public static boolean reachedExit(double x,double z){
        return (int)Math.floor(x)==SIZE-2&&(int)Math.floor(z)==SIZE-2;
    }
    /** Largest collision-safe third-person camera retreat from the avatar. */
    public static float followDistance(double playerX,double playerZ,double yaw){
        return followDistance(WALLS,playerX,playerZ,yaw);
    }
    static float followDistance(boolean[][] walls,double playerX,double playerZ,double yaw){
        double fx=Math.sin(yaw),fz=-Math.cos(yaw);
        float safe=.06f;
        for(float dist=.12f;dist<=1.55f;dist+=.07f){
            if(!canStand(walls,playerX-fx*dist,playerZ-fz*dist,.075))break;
            safe=dist;
        }
        return safe;
    }
    public static int[] start(){return new int[]{1,1};}
    public static int[] exit(){return new int[]{SIZE-2,SIZE-2};}
}
