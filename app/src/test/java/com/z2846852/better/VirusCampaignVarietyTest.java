package com.z2846852.better;

import java.util.HashSet;
import java.util.Set;

import org.junit.Test;
import static org.junit.Assert.*;

/** Exercises authored data through the same formations and fixed clock the player sees. */
public final class VirusCampaignVarietyTest {
    @Test public void authoredMissionsProgressThroughDistinctPlayStyles() {
        Set<String> triples=new HashSet<>();
        Set<Integer> formations=new HashSet<>();
        for(int stage=1;stage<=150;stage++){
            String signature="";
            for(int wave=1;wave<=3;wave++){
                int f=VirusCampaign.formation(stage,wave);
                formations.add(f);
                signature+=f+":";
                assertFalse(VirusCampaign.waveName(stage,wave).isEmpty());
                assertFalse(VirusCampaign.waveHint(stage,wave).isEmpty());
            }
            if(stage==31)assertEquals(30,triples.size());
            triples.add(signature);
        }
        assertEquals(12,formations.size());
        assertTrue("later sectors need more formations, not only HP",triples.size()>=60);
    }

    private VirusModel open(int stage,int wave,int row,int mode) {
        VirusModel m=new VirusModel();
        m.start(stage,1,1,0,1);
        m.configure(mode,0,1,0,false);
        m.spawned=(wave-1)*((m.total+2)/3);
        m.volley=row;
        m.spawnBatch();
        return m;
    }

    @Test public void introAddsThreatsInSeparateSteps() {
        for(int stage=1;stage<=4;stage++)for(int wave=1;wave<=3;wave++)for(int row=0;row<8;row++){
            VirusModel m=open(stage,wave,row,VirusBalance.NORMAL);
            for(VirusModel.Virus v:m.viruses) {
                assertTrue(v.type==VirusModel.BASIC||v.type==VirusModel.SPLIT||
                        stage>=3&&v.type==VirusModel.FAST);
            }
        }
        assertEquals(VirusModel.FAST,open(3,1,0,VirusBalance.NORMAL).viruses.get(0).type);
        assertEquals(VirusModel.EXPLOSIVE,open(6,1,0,VirusBalance.NORMAL).viruses.get(0).type);
        assertEquals(VirusModel.HEALER,open(11,1,0,VirusBalance.NORMAL).viruses.get(0).type);
        assertEquals(VirusModel.SHIELD,open(13,1,0,VirusBalance.NORMAL).viruses.get(0).type);
        assertEquals(VirusModel.SUMMONER,open(21,1,1,VirusBalance.NORMAL).viruses.get(0).type);
    }

    @Test public void gateMovesRealBodiesAndPreservesAnEscapeSide() {
        VirusModel left=open(2,3,0,VirusBalance.NORMAL), right=open(2,3,2,VirusBalance.NORMAL);
        for(VirusModel.Virus v:left.viruses)assertTrue(v.x+v.r<248f);
        for(VirusModel.Virus v:right.viruses)assertTrue(v.x-v.r>113f);
        // Hard keeps its existing pincer geometry rather than using the new scripted gate.
        VirusModel legacy=open(2,3,0,VirusBalance.HARD);
        assertTrue(legacy.viruses.stream().anyMatch(v->v.x>260f));
    }

    @Test public void cometsActuallyAlternateBetweenBurstAndRecovery() {
        VirusModel fast=open(8,3,0,VirusBalance.NORMAL), recovery=open(8,3,1,VirusBalance.NORMAL);
        assertTrue(fast.spawnClock*1.35f<recovery.spawnClock);
        assertTrue(fast.viruses.get(0).vy>fast.viruses.get(1).vy);
    }

    @Test public void onlyBraidedNormalEnemiesInheritCurvedEntry() {
        VirusModel normal=open(4,2,0,VirusBalance.NORMAL), hard=open(4,2,0,VirusBalance.HARD);
        assertTrue(normal.viruses.stream().anyMatch(v->v.course!=0));
        assertTrue(hard.viruses.stream().allMatch(v->v.course==0));
        VirusModel.Virus left=normal.viruses.stream().filter(v->v.course==1).findFirst().get();
        normal.viruses.clear();normal.viruses.add(left);
        left.x=85;left.y=90;left.vy=30;left.vx=63;
        normal.shotClock=normal.spawnClock=100;
        for(int i=0;i<60;i++)normal.step(1f/120);
        float early=left.vx;
        assertTrue(early>63);
        for(int i=0;i<145;i++)normal.step(1f/120);
        assertTrue(left.vx<0);
    }

    @Test public void burstTheRearSupportToSlowItsOwnFormation() {
        VirusModel m=open(11,2,0,VirusBalance.NORMAL);
        VirusModel.Virus support=m.viruses.stream().filter(v->v.escortSignal).findFirst().get();
        VirusModel.Virus escort=m.viruses.get(0);
        assertEquals(VirusModel.HEAVY,escort.type);
        assertEquals(escort.escortGroup,support.escortGroup);
        m.volley=1;
        m.spawnBatch();
        VirusModel.Virus next=m.viruses.stream().filter(v->v.escortGroup==2).findFirst().get();
        m.hit(m.viruses.indexOf(support),support.hp+support.shield);
        assertTrue(escort.slow>1f);
        assertEquals(0f,next.slow,0f);
    }

    @Test public void lateFinalesAlwaysAskForThreeDifferentApproaches() {
        for(int stage=121;stage<=150;stage++){
            Set<Integer> distinct=new HashSet<>();
            for(int w=1;w<=3;w++)distinct.add(VirusCampaign.formation(stage,w));
            assertEquals("mission "+stage,3,distinct.size());
        }
    }
}
