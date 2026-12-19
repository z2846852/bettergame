package com.z2846852.better;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import java.awt.image.BufferedImage;
import java.io.File;
import java.util.HashSet;
import java.util.Set;
import javax.imageio.ImageIO;
import org.junit.Test;

public class VirusWeaponAtlasTest {
    @Test public void allNineStampsHaveDistinctNonemptyInkAndIsolatedEdges() throws Exception {
        var path=new File("src/main/assets",VirusWeaponArt.ATLAS);
        BufferedImage atlas=ImageIO.read(path);
        assertNotNull(atlas);
        final int cell=VirusWeaponArt.CELL;
        assertEquals(cell*9,atlas.getWidth());
        assertEquals(cell,atlas.getHeight());
        Set<Integer> signatures=new HashSet<>();
        for(int i=0;i<9;i++){
            int colored=0,sig=1;
            for(int y=0;y<cell;y++)for(int x=0;x<cell;x++){
                int px=atlas.getRGB(cell*i+x,y);
                int a=px>>>24;
                if(x<2||x>=cell-2||y<2||y>=cell-2) assertEquals("atlas gutter",0,a);
                if(a>=32)colored++;
                sig=sig*31+px;
            }
            assertTrue("contrast coverage for stamp "+i,colored>=350&&colored<=4800);
            assertTrue("duplicate stamp "+i,signatures.add(sig));
        }
    }
}
