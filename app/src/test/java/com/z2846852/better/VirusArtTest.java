package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class VirusArtTest {
    @Test public void existingSkinChoicesKeepTheirSavedIndicesAndAssets() {
        assertEquals("苍蓝",VirusArt.SHIPS[0]);
        assertEquals("赤焰",VirusArt.SHIPS[1]);
        assertEquals("星云",VirusArt.SHIPS[2]);
        assertEquals("ship_0.png",VirusArt.shipAsset(0));
        assertEquals("ship_1.png",VirusArt.shipAsset(1));
        assertEquals("ship_2.png",VirusArt.shipAsset(2));
        assertEquals(0,VirusArt.skinIndex(-9));
    }
    @Test public void aresIsAppendedRatherThanReplacingAnExistingSkin() {
        assertEquals(3,VirusArt.ARES);
        assertEquals("ARES",VirusArt.SHIPS[VirusArt.ARES]);
        assertEquals("ares_ship.png",VirusArt.shipAsset(VirusArt.ARES));
        assertEquals(VirusArt.ARES,VirusArt.skinIndex(444));
    }
}
