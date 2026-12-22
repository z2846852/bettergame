package com.z2846852.better;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.junit.Test;
import static org.junit.Assert.*;

public class VirusMicrolensTest {
    @Test public void everyPackCycleUsesFourDistinctNearSpecimensAndADifferentFarSpecimen(){
        for(int mode=0;mode<5;mode++){
            int seen=0;
            for(int level=1;level<=120;level++){
                int near=VirusMicrolensArt.nearId(level,mode),far=VirusMicrolensArt.farId(level,mode);
                assertTrue(near>=0&&near<4&&far>=0&&far<4);
                assertNotEquals(near,far);
                seen|=1<<near;
                if(level%4==0){assertEquals(15,seen);seen=0;}
            }
        }
    }

    @Test public void allSlideSpecimensUseRealOfflineWebpAssets() throws Exception {
        File dir=new File("src/main/assets/virus/microlens");
        if(!dir.isDirectory())dir=new File("app/src/main/assets/virus/microlens");
        for(String name:VirusMicrolensArt.FILES){
            byte[] data=Files.readAllBytes(new File(dir,name+".webp").toPath());
            assertEquals("RIFF",new String(data,0,4,StandardCharsets.US_ASCII));
            assertEquals("WEBP",new String(data,8,4,StandardCharsets.US_ASCII));
        }
    }
}
