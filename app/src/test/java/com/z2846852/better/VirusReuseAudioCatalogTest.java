package com.z2846852.better;

import static org.junit.Assert.*;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import org.junit.Test;

public final class VirusReuseAudioCatalogTest {
    @Test public void campaignCoversEveryLoopOnMoreThanOneOrdinaryStage(){
        Map<String,Integer> seen=new HashMap<>();
        for(int stage=1;stage<=150;stage++){
            if(stage%5==0)continue;
            String name=VirusReuseAudioCatalog.sector(VirusOrbit.chapter(stage),stage);
            seen.merge(name,1,Integer::sum);
        }
        assertEquals(15,seen.size());
        for(int count:seen.values())assertTrue(count>=6);
        for(int i=1;i<4;i++)assertNotEquals(VirusReuseAudioCatalog.sector(0,i),VirusReuseAudioCatalog.sector(0,i+1));
    }

    @Test public void everySectorTrackVisitsFreshAndDevelopedSections(){
        Map<String,Set<Integer>> sections=new HashMap<>();
        for(int stage=1;stage<=150;stage++){
            if(stage%5==0)continue;
            int chapter=VirusOrbit.chapter(stage);
            String name=VirusReuseAudioCatalog.sector(chapter,stage);
            sections.computeIfAbsent(name,k->new HashSet<>()).add(VirusReuseAudioCatalog.sectorEntryMs(chapter,stage));
        }
        for(Set<Integer> entries:sections.values()){
            assertTrue(entries.contains(0));
            assertEquals(6,entries.size());
        }
        for(int stage=1;stage<=3;stage++)assertEquals(0,VirusReuseAudioCatalog.sectorEntryMs(0,stage));
        assertTrue(VirusReuseAudioCatalog.sectorEntryMs(0,4)>15000);
    }

    @Test public void allBossScoresRecurAndLegacyMixRetainsLaterFights(){
        Map<String,Integer> seen=new HashMap<>();
        int original=0;
        for(int stage=5;stage<=150;stage+=5){
            int kind=VirusBoss.kind(stage);
            String legacy=VirusScoreCatalog.ROOT+VirusScoreCatalog.boss(kind);
            String score=VirusReuseAudioCatalog.boss(kind,stage,legacy);
            int entry=VirusReuseAudioCatalog.bossEntryMs(kind,stage);
            if(score.equals(legacy)){original++;assertEquals(0,entry);}else{
                seen.merge(score,1,Integer::sum);
                if(stage<=40)assertEquals(0,entry);else assertTrue(entry>=36000);
            }
        }
        assertEquals(14,original);
        assertEquals(8,seen.size());
        for(int uses:seen.values())assertEquals(2,uses);
    }

    @Test public void eachEventCanPlayAllThreeSamplesWithoutCrossingGroups(){
        Map<String,Integer> seen=new HashMap<>();
        assertEquals(57,VirusReuseAudioCatalog.cueCount());
        for(int group=0;group<19;group++)for(int chapter=0;chapter<5;chapter++)for(int count=0;count<3;count++){
            int index=VirusReuseAudioCatalog.cueIndex(group,count,chapter);
            assertEquals(group,index/3);
            seen.merge(VirusReuseAudioCatalog.cue(index),1,Integer::sum);
        }
        assertEquals(57,seen.size());
        for(int uses:seen.values())assertEquals(5,uses);
    }
}

