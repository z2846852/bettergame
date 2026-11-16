package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;
import java.util.ArrayDeque;

public final class GameBasicsTest {
    @Test public void backroomsMazeHasReachableExit(){
        assertEquals(15,MazeModel.width());
        assertEquals(15,MazeModel.height());
        int[] start=MazeModel.start();int[] goal=MazeModel.exit();
        boolean[][] seen=new boolean[MazeModel.height()][MazeModel.width()];
        ArrayDeque<int[]> pending=new ArrayDeque<>();pending.add(start);
        seen[start[1]][start[0]]=true;boolean reached=false;
        while(!pending.isEmpty()){
            int[] cur=pending.removeFirst();
            if(cur[0]==goal[0]&&cur[1]==goal[1]){reached=true;break;}
            for(int[] dir:new int[][]{{0,1},{0,-1},{1,0},{-1,0}}){
                int x=cur[0]+dir[0],y=cur[1]+dir[1];
                if(x>=0&&y>=0&&x<MazeModel.width()&&y<MazeModel.height()&&
                        !seen[y][x]&&!MazeModel.wall(x,y)){
                    pending.add(new int[]{x,y});seen[y][x]=true;
                }
            }
        }
        assertTrue("The backrooms exit must be reachable",reached);
    }
    @Test public void mazePhysicalCollision(){
        assertTrue(MazeModel.canStand(1.5,1.5,.18));
        assertFalse(MazeModel.canStand(.5,.5,.18));
        assertFalse(MazeModel.canStand(1.05,1.5,.18));
        int[] exit=MazeModel.exit();
        assertTrue(MazeModel.reachedExit(exit[0]+.5,exit[1]+.5));
    }
    @Test public void actualCubeAndSphereHaveUnitNormals(){
        for(float[] geometry:new float[][]{
                Geometry3D.cubeVertices(),Geometry3D.sphereVertices()}){
            assertEquals(0,geometry.length%6);
            for(int i=0;i<geometry.length;i+=6){
                double x=geometry[i],y=geometry[i+1],z=geometry[i+2];
                double nx=geometry[i+3],ny=geometry[i+4],nz=geometry[i+5];
                assertTrue(Math.abs(x)<=.501&&Math.abs(y)<=.501&&Math.abs(z)<=.501);
                assertEquals(1,Math.sqrt(nx*nx+ny*ny+nz*nz),.00001);
            }
        }
        assertEquals(36*6,Geometry3D.cubeVertices().length);
    }
    @Test public void mergeRuleIsDeterministicAndScoresAreMonotone(){
        assertTrue(MergeRules.canMerge(2,2));
        assertTrue(MergeRules.canMerge(512,512));
        assertFalse(MergeRules.canMerge(512,256));
        assertFalse(MergeRules.canMerge(1024,1024));
        int value=2,total=0;
        while(value<1024){value=MergeRules.merge(value,value);
            total+=MergeRules.scoreForMerge(value);}
        assertEquals(1024,value);
        assertTrue(total>1024);
        assertTrue(MergeRules.radiusScale(512)>MergeRules.radiusScale(2));
    }
    @Test public void thirdPersonCameraStopsBeforeWall(){
        // Start cell is bounded by walls and camera must never enter one.
        double x=1.5,z=1.5,yaw=Math.PI;
        double follow=MazeModel.followDistance(x,z,yaw);
        assertTrue(follow>=.06 && follow<1.55);
        assertTrue(MazeModel.canStand(x-Math.sin(yaw)*follow,
                z+Math.cos(yaw)*follow,.07));
        for(int i=0;i<12;i++){
            double heading=i*Math.PI/6;
            double distance=MazeModel.followDistance(x,z,heading);
            assertTrue(distance>=.06);
            assertTrue(MazeModel.canStand(x-Math.sin(heading)*distance,
                    z+Math.cos(heading)*distance,.07));
        }
    }

    @Test public void absoluteUniverseLevelsHaveSmoothCoordinatesAndFade(){
        for(int boundary=-3;boundary<=3;boundary++){
            double z=boundary*UniverseMath.OCTAVES;
            for(int layer=boundary-2;layer<=boundary+3;layer++){
                double a=UniverseMath.absoluteScale(z-.000001,layer);
                double b=UniverseMath.absoluteScale(z+.000001,layer);
                assertEquals("Same population must not change scale at level seam",
                        a,b,Math.max(.00001,a*.00001));
                double left=UniverseMath.visibility(z-.000001,layer);
                double right=UniverseMath.visibility(z+.000001,layer);
                assertEquals("LOD opacity should be continuous",left,right,.00001);
                assertTrue(left>=0&&left<=1&&right>=0&&right<=1);
            }
        }
        assertEquals(1,UniverseMath.absoluteScale(3,1),1e-10);
        assertEquals(8,UniverseMath.absoluteScale(3,0),1e-10);
    }

    @Test public void universeLevelSeamMaintainsShellContinuity(){
        for(int l=-3;l<=3;l++){
            double boundary=l*UniverseMath.OCTAVES;
            double prev=UniverseMath.shellScale(boundary-1e-7,1);
            double next=UniverseMath.shellScale(boundary+1e-7,0);
            assertEquals("Child becomes parent shell without a scale jump",prev,next,.00001);
            assertTrue(UniverseMath.levelName(l).length()>0);
            double a=UniverseMath.sample(l,5,2);
            assertTrue(a>=0&&a<1);
            assertEquals(a,UniverseMath.sample(l,5,2),0);
        }
        assertEquals(0,UniverseMath.level(0));
        assertEquals(1,UniverseMath.level(3));
        assertEquals(-1,UniverseMath.level(-.5));
    }
}
