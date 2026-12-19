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
        assertTrue(m.stageChallenge.pendingBossReward);
        assertEquals(0f,m.rateBoost,0f);
        for(int i=0;i<500;i++)m.step(STEP);
        assertEquals(0f,m.rateBoost,0f);
        m.bossAnnounced=true;
        m.spawned=m.total-1;
        m.spawnClock=0;
        m.step(STEP);
        assertTrue(m.viruses.stream().anyMatch(v->v.type==VirusModel.BOSS));
        assertFalse(m.stageChallenge.pendingBossReward);
        assertEquals(3.5f,m.rateBoost,0f);
        assertEquals(VirusModel.RUNNING,m.state);
    }

    @Test public void bossRewardSelectedAfterArrivalTakesEffectImmediately(){
        VirusModel m=new VirusModel();
        m.start(5,1,1,VirusModel.NONE,1);
        m.spawned=m.total;
        m.bossAnnounced=true;
        m.shotClock=m.sideClock=100;
        m.shipY=m.targetY=405;
        m.relay.wave=3;
        m.relay.age=2;
        m.viruses.add(new VirusModel.Virus(180,90,0,0,25,1000,0,0xff887766));
        for(int i=0;i<175;i++)m.step(STEP);
        m.aim(180,549);
        for(int i=0;i<80;i++)m.step(STEP);
        assertEquals(VirusStageChallenge.CHOICE_DEFENSE,m.stageChallenge.choice);
        assertFalse(m.stageChallenge.pendingBossReward);
        assertTrue(m.invulnerable>0f);
    }

    @Test public void defeatBelongsToTheDamageActuallyTaken(){
        for(int cause:new int[]{VirusModel.DAMAGE_PULSE,VirusModel.DAMAGE_CONTACT,VirusModel.DAMAGE_BOSS}){
            VirusModel m=new VirusModel();
            m.start(5,1,1,VirusModel.NONE,1);
            m.shields=0;m.spawnClock=m.shotClock=100;
            if(cause==VirusModel.DAMAGE_CONTACT)
                m.viruses.add(new VirusModel.Virus(m.shipX,m.shipY,0,0,15,40,0,0xff8866ff));
            else{
                m.hazard(m.shipX,m.shipY,0,0,20,1,0,0,0xff8866ff);
                m.hazards.get(0).pulse=cause==VirusModel.DAMAGE_PULSE;
            }
            m.step(STEP);
            assertEquals(VirusModel.LOST,m.state);
            assertEquals(cause,m.lastDamage);
            assertEquals(cause==VirusModel.DAMAGE_PULSE,m.damageSummary().contains("红圈"));
        }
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
