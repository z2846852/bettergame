package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class VirusTacticalPayoffTest {
    private static VirusModel bare(int level){
        VirusModel m=new VirusModel();
        m.start(level,1,1,0,1);
        m.spawnClock=m.shotClock=100f;
        return m;
    }

    private static void untilCounterOr(VirusModel m,int frames){
        for(int i=0;i<frames&&m.counterSerial==0;i++)m.step(.02f);
    }

    @Test public void escapingTheActualPulseWindowLaunchesExactlyOneVolley(){
        VirusModel m=bare(3);
        m.pulseClock=.01f;
        m.step(.02f);
        assertTrue(m.hazards.get(0).counterPulse);
        m.aim(290,535);
        untilCounterOr(m,130);
        assertEquals(1,m.counterSerial);
        assertEquals(1,m.shields);
        assertEquals(3,m.shots.stream().filter(s->s.kind==VirusModel.FROST).count());
        assertEquals(0,m.coins);
        for(int i=0;i<60;i++)m.step(.02f);
        assertEquals(1,m.counterSerial);
    }

    @Test public void standingInPulseOrInvulnerabilityDoesNotEarnACounter(){
        VirusModel standing=bare(3);
        standing.pulseClock=.01f;
        untilCounterOr(standing,125);
        assertEquals(0,standing.counterSerial);
        assertEquals(0,standing.shields);
        assertEquals(1,standing.damageSerial);

        VirusModel protectedShip=bare(3);
        protectedShip.pulseClock=.01f;
        protectedShip.step(.02f);
        protectedShip.invulnerable=3f;
        protectedShip.aim(290,535);
        untilCounterOr(protectedShip,125);
        assertEquals(0,protectedShip.counterSerial);
        assertEquals(1,protectedShip.shields);
    }

    private static VirusModel choose(float depth){
        VirusModel m=bare(4);
        m.pulseClock=100;
        m.spawned=(m.total+2)/3+1;
        m.shipY=m.targetY=430;
        for(int i=0;i<140;i++)m.step(.02f);
        m.aim(180,depth);
        for(int i=0;i<80&&m.stageChallenge.phase!=VirusStageChallenge.PHASE_REWARD;i++)m.step(.02f);
        assertEquals(VirusStageChallenge.PHASE_REWARD,m.stageChallenge.phase);
        return m;
    }

    @Test public void sameLevelAttackOrRetreatGrantDifferentRunOnlyAdvantages(){
        VirusModel forward=choose(300), retreat=choose(550);
        assertEquals(VirusStageChallenge.CHOICE_ATTACK,forward.stageChallenge.choice);
        assertEquals(VirusStageChallenge.CHOICE_DEFENSE,retreat.stageChallenge.choice);
        assertTrue(forward.rateBoost>3); assertEquals(0,forward.invulnerable,0);
        assertTrue(retreat.invulnerable>2); assertEquals(0,retreat.rateBoost,0);
        assertEquals(0,forward.coins); assertEquals(0,retreat.coins);
        assertEquals(forward.settleReward(false),retreat.settleReward(false));
    }

    @Test public void otherModesKeepTheirExistingPulseVersusShipBehavior(){
        VirusModel m=bare(3);
        m.configure(VirusBalance.HARD,0,1,0,false);
        m.pulseClock=.01f;
        m.step(.02f);
        assertFalse(m.hazards.get(0).counterPulse);
        m.aim(300,535);
        untilCounterOr(m,125);
        assertEquals(0,m.counterSerial);
        assertEquals(VirusStageChallenge.PHASE_IDLE,m.stageChallenge.phase);
    }
}
