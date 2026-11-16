package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public final class UniverseDiveTest {
    @Test public void bothPinchDirectionsMaintainVisiblePopulations(){
        for(double zoom:new double[]{-150,-30,-6,-.3,0,.3,1.5,2.9,3.0,3.1,6,30,150}){
            long stage=UniverseMath.level(zoom);
            int visible=0;
            for(int offset=-2;offset<=3;offset++){
                long level=stage+offset;
                if(UniverseMath.visibility(zoom,level)<.12)continue;
                for(int i=0;i<110;i++){
                    double x=UniverseMath.displayCoordinate(zoom,level,i,0);
                    double y=UniverseMath.displayCoordinate(zoom,level,i,1);
                    double r=UniverseMath.displayRadius(zoom,level,i);
                    assertTrue(Double.isFinite(x)&&Double.isFinite(y)&&Double.isFinite(r));
                    assertTrue(Math.abs(x)<=4.01&&Math.abs(y)<=2.31);
                    if(Math.abs(x)<3.7&&Math.abs(y)<2.2&&r>.04)visible++;
                }
            }
            assertTrue("Zoom "+zoom+" must have a non-empty field, got "+visible,
                    visible>15);
        }
    }
    @Test public void sameStarDoesNotTeleportAtLodSeam(){
        for(int level=-4;level<=4;level++){
            double seam=level*UniverseMath.OCTAVES;
            for(int i=0;i<16;i++)for(int axis=0;axis<3;axis++){
                double a=UniverseMath.displayCoordinate(seam-.00001,level,i,axis);
                double b=UniverseMath.displayCoordinate(seam+.00001,level,i,axis);
                assertEquals("Same object must move continuously",a,b,.0004);
            }
            double radA=UniverseMath.displayRadius(seam-.00001,level,5);
            double radB=UniverseMath.displayRadius(seam+.00001,level,5);
            assertEquals(radA,radB,.00001);
        }
    }
}
