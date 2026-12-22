package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;
import static com.z2846852.better.VirusRebuildEquipment.*;

public class VirusReserveTechniqueTest {
    private VirusModel stage(int weapon) {
        VirusModel m=new VirusModel();m.rebuilt=true;m.start(4,1,1,VirusModel.NONE,1);
        m.loadout.begin(weapon); m.spawned=1; return m;
    }
    private VirusModel.Virus foe(VirusModel m,int type,int x,int y) {
        VirusModel.Virus v=new VirusModel.Virus(x,y,0,0,13,1_000,0,0);v.type=type;m.viruses.add(v);return v;
    }
    private void settle(VirusModel m) { m.loadout.tick(.26f); }

    @Test public void railEarnsExactlyOneNewLaneAndCannotSpendItIntoAir() {
        VirusModel m=stage(RAIL);
        VirusModel.Virus a=foe(m,VirusModel.HEAVY,180,345),b=foe(m,VirusModel.BASIC,180,292);
        VirusModel.Virus c=foe(m,VirusModel.BASIC,241,360);
        assertTrue(m.loadout.fireReserve(m));int aHit=a.hp,bHit=b.hp;
        assertEquals("换轨追射",m.loadout.actionName(m));assertFalse(m.loadout.fireReserve(m));settle(m);
        assertEquals(ActionState.CHANGE_LANE,m.loadout.reserveState(m));
        m.shipX=100;assertEquals(ActionState.AIM_NEW,m.loadout.reserveState(m));
        assertFalse(m.loadout.fireReserve(m));assertTrue(m.loadout.hasFollow(m));
        m.shipX=241;assertTrue(m.loadout.fireReserve(m));assertTrue(c.hp<1000);
        assertEquals(aHit,a.hp);assertEquals(bHit,b.hp);assertFalse(m.loadout.hasFollow(m));
        assertEquals(ActionState.COOLDOWN,m.loadout.reserveState(m));
    }

    @Test public void guardContactAloneCannotEarnRailTechnique() {
        VirusModel m=stage(RAIL);
        foe(m,VirusModel.BASIC,180,370);
        VirusModel.Virus rear=foe(m,VirusModel.HEALER,180,280);
        rear.tactics.lesson=VirusRoleCombat.LESSON_PURSUIT;
        assertTrue(m.loadout.fireReserve(m));assertEquals(1000,rear.hp);assertFalse(m.loadout.hasFollow(m));
    }

    @Test public void arcJumpsFromCasterCorpseNotShipAndDoesNotHitAnyoneTwice() {
        VirusModel m=stage(ARC);
        VirusModel.Virus source=foe(m,VirusModel.SHIELD,52,290);source.hp=1;
        VirusModel.Virus one=foe(m,VirusModel.BASIC,145,285),two=foe(m,VirusModel.BASIC,232,277),three=foe(m,VirusModel.BASIC,327,277);
        VirusModel.Virus byShip=foe(m,VirusModel.BASIC,210,505);
        assertTrue(m.loadout.fireReserve(m));assertFalse(m.viruses.contains(source));
        assertFalse(m.loadout.fireReserve(m));settle(m);float before=m.loadout.reserveRemaining();
        assertTrue(m.loadout.fireReserve(m));
        assertTrue(one.hp<two.hp&&two.hp<three.hp&&three.hp<1000);assertEquals(1000,byShip.hp);
        assertEquals(before-2,m.loadout.reserveRemaining(),.0001f);
        assertFalse(m.loadout.fireReserve(m));
    }

    @Test public void noArcsFromAlreadySuppressedSupportOrRandomBasic() {
        VirusModel m=stage(ARC);
        foe(m,VirusModel.BASIC,155,410);
        VirusModel.Virus shield=foe(m,VirusModel.SHIELD,191,375);shield.tactics.jam=2;
        assertTrue(m.loadout.fireReserve(m));assertFalse(m.loadout.hasFollow(m));
    }

    @Test public void noAnchorNeighbourMeansWaitThenNewTargetCanArriveInWindow() {
        VirusModel m=stage(ARC);foe(m,VirusModel.HEALER,179,330);
        assertTrue(m.loadout.fireReserve(m));settle(m);
        assertEquals(ActionState.WAIT_CHAIN,m.loadout.reserveState(m));
        VirusModel.Virus arriving=foe(m,VirusModel.BASIC,175,250);
        assertTrue(m.loadout.fireReserve(m));assertTrue(arriving.hp<1000);
    }

    @Test public void shatterClearsOnlyManualSlowNotOtherWeaponSlow() {
        VirusModel m=stage(CRYO);
        VirusModel.Virus a=foe(m,VirusModel.BASIC,160,355),b=foe(m,VirusModel.HEAVY,190,381);
        VirusModel.Virus untouched=foe(m,VirusModel.HEAVY,44,256);a.slow=.9f;
        assertTrue(m.loadout.fireReserve(m));int hp=a.hp;settle(m);
        assertEquals("碎冰齐射",m.loadout.actionName(m));assertTrue(a.slowed()&&b.slowed());
        assertTrue(m.loadout.fireReserve(m));assertTrue(a.hp<hp&&b.hp<hp);
        assertEquals(0,a.reserveIce,0f);assertEquals(.9f,a.slow,0f);assertTrue(a.slowed());assertFalse(b.slowed());
        assertEquals(1000,untouched.hp);assertFalse(m.loadout.fireReserve(m));
    }

    @Test public void lostOpportunityNeverResetsBaseCooldownOrLeaksBetweenWavesOrRetries() {
        VirusModel m=stage(CRYO);
        foe(m,VirusModel.BASIC,170,345);foe(m,VirusModel.BASIC,190,360);
        assertTrue(m.loadout.fireReserve(m));int wave=m.planWave++;
        assertFalse(m.loadout.hasFollow(m));m.planWave=wave;
        m.loadout.tick(3.21f);assertFalse(m.loadout.hasFollow(m));
        assertEquals(12f-3.21f,m.loadout.reserveRemaining(),.0001f);
        m.loadout.begin(RAIL);assertFalse(m.loadout.hasFollow(m));assertEquals(0,m.loadout.reserveRemaining(),0f);
    }

    @Test public void actualFixedStepsGateAndReleaseUsingTheSameBattleClockAsMotion() {
        VirusModel m=stage(CRYO);
        VirusModel.Virus a=foe(m,VirusModel.BASIC,144,348),b=foe(m,VirusModel.BASIC,190,369);
        a.vy=b.vy=50;m.shotClock=99;
        assertTrue(m.loadout.fireReserve(m));float start=a.y;
        for(int i=0;i<20;i++)m.step(1/60f);
        assertEquals(8,a.y-start,.012f);assertEquals("碎冰齐射",m.loadout.actionName(m));
        assertTrue(m.loadout.fireReserve(m));float shattered=a.y;
        for(int i=0;i<20;i++)m.step(1/60f);
        assertEquals(50/3f,a.y-shattered,.012f);
    }
}
