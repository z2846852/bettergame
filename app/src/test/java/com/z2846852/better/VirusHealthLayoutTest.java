package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class VirusHealthLayoutTest {
    @Test public void exactStage21CollisionKeepsBothLabels(){
        VirusHealthLayout layout=new VirusHealthLayout(120);
        assertTrue(layout.place(317.5f,179.2f,12,8,16));
        assertEquals(317.5f,layout.x,.01f);
        float first=layout.baseline;
        assertTrue(layout.place(331.9f,179.2f,13,8,16));
        assertFalse(layout.compact);
        assertTrue(Math.abs(layout.baseline-first)>10 || Math.abs(layout.x-317.5f)>=20);
    }
    @Test public void allLabelsStayTightToArenaAtEdges(){
        VirusHealthLayout layout=new VirusHealthLayout(120);
        for(float y:new float[]{45,57,179,583,597}){
            for(float x:new float[]{3,10,180,350,359}){
                if(!layout.place(x,y,14,10,18))continue;
                assertTrue(layout.x>=12 && layout.x<=348);
                float top=layout.baseline-(layout.compact?3:12);
                float bottom=layout.baseline+(layout.compact?3:4.8f);
                assertTrue(top>=45 && bottom<=598);
            }
        }
    }
    @Test public void sceneClearRemovesPreviousFrameReservations(){
        VirusHealthLayout layout=new VirusHealthLayout(3);
        for(int pass=0;pass<2;pass++){
            layout.clear();
            assertTrue(layout.place(180f,220f,20f,10f,18f));
            assertEquals(223.2f,layout.baseline,.001f);
            assertFalse(layout.compact);
        }
    }
}
