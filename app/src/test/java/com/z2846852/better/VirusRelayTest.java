package com.z2846852.better;

import java.util.HashSet;
import org.junit.Test;

import static org.junit.Assert.*;

/** Exercise with fixed-step movement, real projectile collision and touch commands, no Android. */
public class VirusRelayTest {
    private static final float DT=1f/120;
    private VirusModel start(int level){
        VirusModel m=new VirusModel();
        m.start(level,1,1,0,1);
        m.spawnClock=100;
        m.step(DT);
        return m;
    }
    private void steps(VirusModel m,int ticks){for(int i=0;i<ticks;i++)m.step(DT);}
    @Test public void uniqueRoutesAndFirstSector(){
        HashSet<String> routes=new HashSet<>();
        for(int level=1;level<=150;level++){
            int a=VirusRelay.task(level,1),b=VirusRelay.task(level,2),c=VirusRelay.task(level,3);
            assertTrue(a!=b&&b!=c&&a!=c);
            assertEquals(level%5==0,c==VirusRelay.LOCK);
            assertTrue(routes.add(VirusRelay.route(level)));
        }
        assertEquals(150,routes.size());
        for(int i=0;i<5;i++)assertEquals(i,VirusRelay.task(i+1,1));
    }
    @Test public void forkHasTwoTradeoffsAndNoIdleAutoClaim(){
        VirusModel left=start(1);steps(left,176);assertEquals(0,left.relay.success);
        left.aim(97,521);steps(left,36);
        assertTrue(left.relay.scatter>3);assertEquals(1,left.shields);
        assertTrue(left.shots.stream().anyMatch(s->s.kind==VirusModel.SPREAD));
        left.aim(276,521);steps(left,35);
        assertEquals(1,left.relay.success);assertEquals(3,left.coins);
        VirusModel right=start(1);steps(right,176);right.aim(276,521);steps(right,45);
        assertEquals(2,right.shields);assertEquals(0,right.relay.scatter,0);
        assertEquals(1,right.relay.success);
    }
    @Test public void lensNeedsThreeSeparatePelletsAndFiresLasers(){
        VirusModel m=start(2);m.shots.clear();m.shotClock=99;
        VirusRelay a=m.relay;
        assertEquals(VirusRelay.LENS,a.kind);
        m.shoot(a.x,a.y,0,0,7,VirusModel.NONE);steps(m,6);
        assertEquals(1,a.shots);assertTrue(a.open);
        m.shoot(a.x,a.y,0,0,7,VirusModel.NONE);m.shoot(a.x,a.y,0,0,7,VirusModel.NONE);
        steps(m,1);assertFalse(a.open);assertEquals(3,a.shots);
        m.viruses.add(new VirusModel.Virus(m.shipX,170,0,0,10,7,0,0));steps(m,1);
        assertEquals(1,m.kills);assertTrue(a.laser>3);
    }
    @Test public void droneRequiresFollowingAndCanTrackAfterwards(){
        VirusModel m=start(3);VirusRelay a=m.relay;
        for(int i=0;i<110;i++){
            m.aim(a.x,a.y);m.step(DT);
            if(i<60)assertTrue(a.open);
        }
        assertTrue(a.wing>5);assertTrue(m.shots.stream().anyMatch(s->s.kind==VirusModel.MISSILE));
        float x=a.wingX;
        m.aim(17,488);steps(m,30);assertTrue(Math.abs(a.wingX-x)>65);
    }
    @Test public void chainEnforcesOrder(){
        VirusModel m=start(4);VirusRelay a=m.relay;
        m.aim(a.x2,a.y2);steps(m,36);assertFalse(a.locked);
        m.aim(a.x,a.y);steps(m,36);assertTrue(a.locked&&a.open);
        m.aim(a.x2,a.y2);steps(m,36);assertTrue(a.bolt>1);
        assertEquals(1,a.success);
    }
    @Test public void strikeIsSingleUseAndHasTravelTimeAndRange(){
        VirusModel m=start(5);VirusRelay a=m.relay;
        m.shots.clear();m.shotClock=100;
        m.viruses.add(new VirusModel.Virus(86,122,0,2,11,20,0,0));
        m.viruses.add(new VirusModel.Virus(285,115,0,2,11,20,0,0));
        assertFalse(a.tap(m,80,43));assertTrue(a.tap(m,80,120));assertFalse(a.tap(m,283,120));
        steps(m,35);assertEquals(0,m.kills);steps(m,6);
        assertEquals(1,m.kills);assertEquals(1,m.viruses.size());assertTrue(a.shock>0);
    }
    @Test public void grazeRequiresNonCollidingApproachAndEscape(){
        VirusModel m=start(3);m.spawned=(m.total+2)/3+1;m.shotClock=100;
        VirusModel.Virus v=new VirusModel.Virus(m.shipX+38,m.shipY,0,0,12,20,0,0);
        m.viruses.add(v);steps(m,1);
        assertEquals(VirusRelay.GRAZE,m.relay.kind);assertTrue(m.relay.locked);
        m.aim(90,m.shipY);steps(m,8);assertTrue(v.slow>3);assertEquals(1,m.shields);
        assertEquals(1,m.relay.success);
        VirusModel crash=start(3);crash.spawned=crash.total/3+1;
        crash.viruses.add(new VirusModel.Virus(crash.shipX,crash.shipY,0,0,12,20,0,0));
        steps(crash,8);assertEquals(0,crash.shields);assertEquals(0,crash.relay.success);
    }
    @Test public void weaknessCancelsRealBossWindup(){
        VirusModel m=start(5);m.spawned=m.total-1;m.spawn();m.shots.clear();m.shotClock=99;
        VirusModel.Virus v=m.viruses.get(0);v.y=150;v.warning=.85f;v.shield=18;
        m.step(DT);assertTrue(m.relay.hasCore());int hp=v.hp;
        for(int i=0;i<3;i++)m.shoot(m.relay.x,m.relay.y,0,-10,2,0);
        m.step(DT);assertEquals(0,v.warning,0);assertEquals(0,v.shield);assertTrue(v.hp<hp);
        assertEquals(1,m.relay.success);
    }
    @Test public void triplePayoutAndNewRunCannotReuseRelayState(){
        VirusModel m=start(1);m.aim(m.relay.x,m.relay.y);steps(m,25);assertEquals(1,m.relay.success);
        m.spawned=10;m.step(DT);
        for(int i=0;i<3;i++)m.shoot(m.relay.x,m.relay.y,0,0,2,0);
        m.step(DT);assertEquals(2,m.relay.success);
        m.spawned=19;m.step(DT);
        for(int i=0;i<100;i++){m.aim(m.relay.x,m.relay.y);m.step(DT);}
        assertEquals(3,m.relay.success);assertEquals(7,m.relay.mask);assertEquals(12,m.coins);assertEquals(12,m.relay.gold);
        m.start(1,1,1,0,1);assertEquals(0,m.relay.success);assertEquals(0,m.relay.mask);
        assertEquals(0,m.relay.wing,0);assertEquals(0,m.relay.laser,0);assertEquals(0,m.relay.scatter,0);
    }
}
