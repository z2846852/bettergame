package com.z2846852.better;

import static org.junit.Assert.*;
import org.junit.Test;

public class VirusReuseRotationTest {
    @Test public void earlyCampaignUsesEightDistinctLiveArenas(){
        boolean[] used=new boolean[32];
        for(int level=1;level<=8;level++){
            assertTrue(VirusReuseRotation.liveArena(level,VirusBalance.NORMAL));
            int id=VirusReuseArenas.arenaId(level,VirusBalance.NORMAL);
            assertFalse(used[id]);
            used[id]=true;
        }
    }

    @Test public void normalCampaignReusesAllNewArenasAndKeepsEveryLegacyArena(){
        int[] live=new int[32],archive=new int[25];
        for(int level=1;level<=VirusBalance.MAX_STAGE;level++){
            if(VirusReuseRotation.liveArena(level,VirusBalance.NORMAL))
                live[VirusReuseArenas.arenaId(level,VirusBalance.NORMAL)]++;
            else
                archive[VirusArchiveArt.arenaId(level)]++;
        }
        for(int i=0;i<live.length;i++)assertTrue("live arena "+i+" recurs",live[i]>=2);
        for(int i=0;i<archive.length;i++)assertTrue("archive arena "+i+" reachable",archive[i]>=1);
    }
}
