package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;
import java.util.ArrayDeque;

public final class GameBasicsTest {
    @Test public void mazeHasReachableExit(){
        assertEquals(9,MazeModel.width());
        assertEquals(9,MazeModel.height());
        boolean[][] seen=new boolean[MazeModel.height()][MazeModel.width()];
        ArrayDeque<int[]> pending=new ArrayDeque<>();pending.add(MazeModel.start());
        int[] s=MazeModel.start();seen[s[1]][s[0]]=true;
        boolean reached=false;
        while(!pending.isEmpty()){
            int[] p=pending.removeFirst();
            if(MazeModel.reachedExit(p[0]+.5,p[1]+.5)){reached=true;break;}
            for(int[] d:new int[][]{{0,1},{0,-1},{1,0},{-1,0}}){
                int x=p[0]+d[0],y=p[1]+d[1];
                if(x>=0&&y>=0&&x<9&&y<9&&!seen[y][x]&&!MazeModel.wall(x,y)){
                    seen[y][x]=true;pending.add(new int[]{x,y});
                }
            }
        }
        assertTrue("The 3D maze must be playable and solvable",reached);
    }
    @Test public void wallsBlockPlayerMovement(){
        assertTrue(MazeModel.canStand(1.5,1.5,.18));
        assertFalse(MazeModel.canStand(.5,.5,.18));
        assertFalse(MazeModel.canStand(1.05,1.5,.18));
        assertTrue(MazeModel.reachedExit(7.5,7.5));
    }
    @Test public void actualCubeHas36VerticesWithUnitNormals(){
        float[] cube=Geometry3D.cubeVertices();
        assertEquals(36*6,cube.length);
        for(int i=0;i<cube.length;i+=6){
            double x=cube[i],y=cube[i+1],z=cube[i+2];
            double nx=cube[i+3],ny=cube[i+4],nz=cube[i+5];
            assertTrue(Math.abs(x)<=.5&&Math.abs(y)<=.5&&Math.abs(z)<=.5);
            assertEquals(1.0,Math.sqrt(nx*nx+ny*ny+nz*nz),1e-9);
        }
    }
}
