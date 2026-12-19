package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public final class VirusPlaytestPacingTest {
    private static final float STEP=1f/120f;

    @Test public void bossChoicesCanResolveBeforeTheBossArrives(){
        VirusModel m=new VirusModel();
        m.start(10,60,60,VirusModel.LASER,20);
        m.spawned=m.total-3;
        m.spawnClock=100;
        m.shotClock=m.sideClock=100;
        m.shipY=m.targetY=408;
        m.relay.wave=3;
        m.relay.age=2;
        m.step(STEP);
        assertEquals(VirusStageChallenge.PHASE_TELEGRAPH,m.stageChallenge.phase);
        assertTrue(m.viruses.isEmpty());
        assertFalse(m.bossAnnounced);
        for(int i=0;i<175;i++)m.step(STEP);
        assertEquals(VirusStageChallenge.PHASE_ACTIVE,m.stageChallenge.phase);
        m.aim(180,285);
        for(int i=0;i<85;i++)m.step(STEP);
        assertEquals(VirusStageChallenge.CHOICE_ATTACK,m.stageChallenge.choice);
        assertTrue(m.rateBoost>0);
        assertEquals(VirusModel.RUNNING,m.state);
    }

    @Test public void lateStragglerGetsAnotherPassButOnlyOnNormal(){
        for(int mode:new int[]{VirusBalance.NORMAL,VirusBalance.HARD}){
            VirusModel m=new VirusModel();m.start(2,1,1,VirusModel.NONE,1);
            m.configure(mode,0,1,0,false);m.spawned=m.total;
            m.shotClock=100;
            VirusModel.Virus stray=new VirusModel.Virus(48,VirusModel.H+20,0,60,14,100,0,0xffe32455);
            stray.passes=1;
            m.viruses.add(stray);
            m.step(STEP);
            assertEquals(2,stray.passes);
            assertEquals(100,stray.hp);
            assertEquals(VirusModel.RUNNING,m.state);
            assertEquals(mode==VirusBalance.NORMAL?180f:48f,stray.x,0);
        }
    }

    @Test public void firstSideTargetsRewardASweepWithoutAcceleratingTheOpening(){
        VirusModel m=new VirusModel();m.start(1,1,1,VirusModel.NONE,1);
        for(int i=0;i<280;i++)m.step(STEP);
        assertEquals(0,m.spawned);
        for(int i=0;i<22;i++)m.step(STEP);
        assertEquals(3,m.spawned);
        assertTrue(m.viruses.stream().anyMatch(v->v.x==78f&&v.vx==0));
        assertTrue(m.viruses.stream().anyMatch(v->v.x==282f&&v.vx==0));
    }
}
