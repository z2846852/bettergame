package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

/** Battles still use the same fixed step; this verifies safe space and readable timing in that model. */
public class VirusPacingTest {
    private static final float DT=1f/120;
    private void advance(VirusModel m,float seconds){for(int i=0;i<Math.round(seconds/DT);i++)m.step(DT);}

    @Test public void ordinaryOpeningLetsYouSteerAndStartFiringBeforeEnemiesArrive() {
        VirusModel m=new VirusModel();m.start(1,1,1,0,1);
        m.aim(112,501);advance(m,2.4f);
        assertEquals(0,m.spawned);assertEquals(112,m.shipX,.01f);
        assertTrue(m.fireSerial>0);assertEquals(0,m.damageSerial);
        advance(m,.2f);
        assertEquals(3,m.spawned);
        advance(m,1.55f);assertEquals(6,m.spawned);
        advance(m,1.70f);assertEquals(9,m.spawned);
        assertEquals(24,m.total);assertTrue(m.spawnClock>2.8f);
    }

    @Test public void preparationDoesNotConsumeLimitedBoostOrShieldTime() {
        VirusModel m=new VirusModel();m.start(1,1,1,0,1);
        m.boost=8;m.rateBoost=6;m.invulnerable=2.5f;
        advance(m,2.4f);
        assertEquals(8f,m.boost,0f);assertEquals(6f,m.rateBoost,0f);assertEquals(2.5f,m.invulnerable,0f);
        advance(m,.35f);
        assertTrue(m.spawned>0&&m.boost<8f&&m.rateBoost<6f&&m.invulnerable<2.5f);
    }

    @Test public void thirdStageWarningIsLaterAndLeavesTimeToReact() {
        VirusModel stay=new VirusModel(), steer=new VirusModel();
        for(VirusModel m:new VirusModel[]{stay,steer}) {
            m.start(3,1,1,0,1);
            m.spawnClock=100;m.shotClock=100;
            advance(m,7.7f);assertEquals(0,m.hazards.size());
            advance(m,.12f);assertEquals(1,m.hazards.size());
            assertTrue(m.hazards.get(0).lead>=1.8f);
            advance(m,1.18f);assertEquals(1,m.shields);
        }
        steer.aim(steer.shipX+76,steer.shipY);
        advance(steer,.86f);advance(stay,.86f);
        assertEquals(1,steer.shields);assertEquals(0,stay.shields);
    }

    @Test public void hardAndEndlessDoNotInheritNormalLaunchOrSlowdown() {
        for(int mode:new int[]{VirusBalance.HARD,VirusBalance.NIGHTMARE,VirusBalance.ENDLESS,VirusBalance.CHALLENGE}){
            VirusModel m=new VirusModel();m.start(1,1,1,0,1);m.configure(mode,0,1,0,false);
            advance(m,.13f);assertEquals(6,m.spawned);
            assertEquals(1f,VirusBalance.fallSpeed(1,mode),0f);
        }
    }
}
