package com.z2846852.better;

import static org.junit.Assert.*;
import java.util.HashSet;
import org.junit.Test;

public final class VirusScoreCatalogTest {
    @Test public void everySectorAndBossHaveDistinctLocalAudio(){
        HashSet<String> tracks=new HashSet<>();
        for(int i=0;i<5;i++)assertTrue(tracks.add(VirusScoreCatalog.sector(i)));
        for(int i=0;i<8;i++)assertTrue(tracks.add(VirusScoreCatalog.boss(i)));
        assertEquals(13,tracks.size());
        assertEquals(VirusScoreCatalog.sector(0),VirusScoreCatalog.sector(5));
        assertEquals(VirusScoreCatalog.boss(7),VirusScoreCatalog.boss(-1));
    }
    @Test public void sectorsBeginInProgressivelyDifferentPartsOfTheTrack(){
        for(int chapter=0;chapter<5;chapter++){
            assertEquals(0,VirusScoreCatalog.sectorEntryMs(chapter,1));
            assertEquals(0,VirusScoreCatalog.sectorEntryMs(chapter,6));
            for(int stage=2;stage<=5;stage++){
                int entry=VirusScoreCatalog.sectorEntryMs(chapter,stage);
                assertTrue(entry>VirusScoreCatalog.sectorEntryMs(chapter,stage-1));
                assertTrue(entry<80000);
            }
        }
        assertEquals(17778,VirusScoreCatalog.sectorEntryMs(0,2));
    }
    @Test public void musicLevelKeepsHeadroomAndBendsForAttentionCues(){
        assertEquals(0f,VirusScoreCatalog.gain(-1,false),.0001f);
        assertEquals(0f,VirusScoreCatalog.gain(0,true),.0001f);
        assertEquals(.51f,VirusScoreCatalog.gain(666,false),.0001f);
        assertEquals(.2142f,VirusScoreCatalog.gain(42,false),.0001f);
        assertTrue(VirusScoreCatalog.gain(100,true)<.16f);
    }
}
