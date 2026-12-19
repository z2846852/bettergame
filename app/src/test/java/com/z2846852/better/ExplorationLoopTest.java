package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class ExplorationLoopTest {
    private static boolean reachable(MazeExpedition r,int x,int z){
        boolean[][] visited=new boolean[MazeModel.SIZE][MazeModel.SIZE];
        java.util.ArrayDeque<Integer> queue=new java.util.ArrayDeque<>();
        queue.add(MazeModel.SIZE+1);visited[1][1]=true;
        while(!queue.isEmpty()){
            int p=queue.remove(),a=p%MazeModel.SIZE,b=p/MazeModel.SIZE;
            if(a==x&&b==z)return true;
            for(int i=0;i<4;i++){
                int aa=a+(i==0?1:i==1?-1:0);
                int bb=b+(i==2?1:i==3?-1:0);
                if(MazeModel.wall(r.walls,aa,bb)||visited[bb][aa])continue;
                visited[bb][aa]=true;queue.add(bb*MazeModel.SIZE+aa);
            }
        }
        return false;
    }
    @Test public void differentFloorsAndEveryRelayPairCanUnlock(){
        String prior="";
        for(int f=0;f<MazeExpedition.FLOOR_COUNT;f++){
            MazeExpedition sample=new MazeExpedition(f);
            String w=java.util.Arrays.deepToString(sample.walls);
            assertNotEquals(prior,w);prior=w;
            for(int i=0;i<3;i++)for(int j=i+1;j<3;j++){
                MazeExpedition r=new MazeExpedition(f);
                int[] exit=MazeModel.exit();
                assertEquals(MazeExpedition.LOCKED,r.step(exit[0]+.5f,exit[1]+.5f,.02f));
                assertEquals(MazeExpedition.NO_EVENT,r.step(exit[0]+.5f,exit[1]+.5f,.02f));
                assertFalse(r.escaped());
                assertTrue(reachable(r,r.cols[i],r.rows[i]));
                assertTrue(reachable(r,r.cols[j],r.rows[j]));
                assertTrue(reachable(r,exit[0],exit[1]));
                assertTrue(MazeModel.canStand(r.walls,r.cols[i]+.5,r.rows[i]+.5,.18));
                assertEquals(MazeExpedition.RELAY,r.step(r.cols[i]+.5f,r.rows[i]+.5f,.02f));
                assertEquals(MazeExpedition.NO_EVENT,r.step(r.cols[i]+.5f,r.rows[i]+.5f,.02f));
                assertEquals(MazeExpedition.OPEN,r.step(r.cols[j]+.5f,r.rows[j]+.5f,.02f));
                assertEquals(2,r.powered());
                assertEquals(MazeExpedition.EXIT,r.step(exit[0]+.5f,exit[1]+.5f,.02f));
                assertTrue(r.escaped());
                assertEquals(MazeExpedition.NO_EVENT,r.step(exit[0]+.5f,exit[1]+.5f,.02f));
            }
        }
    }
    @Test public void surveyRequiresCorrectLayerAndVisibleSignalThenRestoresProgress(){
        UniverseSurvey s=new UniverseSurvey(0);
        for(int n=0;n<60;n++){
            int sig=UniverseSurvey.signature(n);
            long layer=UniverseSurvey.layer(n);
            assertFalse(s.record(layer+1,sig));
            assertFalse(s.record(layer,(sig+1)%3));
            assertFalse(s.record(layer,21+sig));
            assertTrue(UniverseMath.visibility(layer*UniverseMath.OCTAVES+.68,layer)>.12);
            assertTrue(s.record(layer,sig));
            assertEquals(n+1,s.completed());
            assertFalse(s.record(layer,sig));
            assertEquals(s.taskText(),new UniverseSurvey(s.completed()).taskText());
        }
    }
}
