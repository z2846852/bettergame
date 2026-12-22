package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class VirusRebuildEquipmentTest {
    private VirusModel started(int selected) {
        VirusModel m=new VirusModel();
        m.rebuilt=true;
        m.start(8,1,1,VirusModel.NONE,1);
        m.loadout.begin(selected);
        m.spawned=1;
        return m;
    }

    private VirusModel.Virus enemy(VirusModel m,int type,float x,float y) {
        VirusModel.Virus v=new VirusModel.Virus(x,y,0,0,15,1_000,0,0);
        v.type=type;
        m.viruses.add(v);
        return v;
    }

    @Test public void repairRequiresMissingShieldAndNeverOverfills() {
        VirusModel m=started(VirusRebuildEquipment.RAIL);
        VirusRebuildEquipment.Run e=m.loadout;
        assertFalse(e.use(m,VirusRebuildEquipment.REPAIR));
        assertEquals(1,e.remaining(VirusRebuildEquipment.REPAIR));
        m.shields=0;
        assertTrue(e.use(m,VirusRebuildEquipment.REPAIR));
        assertEquals(m.maxShields,m.shields);
        assertEquals(0,e.remaining(VirusRebuildEquipment.REPAIR));
        assertEquals(2,m.lastSkillKind);
    }

    @Test public void preparationAndEmptyTargetsCannotConsumeEffects() {
        VirusModel m=started(VirusRebuildEquipment.ARC);
        m.spawned=0;
        assertFalse(m.loadout.use(m,VirusRebuildEquipment.PHASE));
        assertEquals(2,m.loadout.remaining(VirusRebuildEquipment.PHASE));
        m.spawned=1;
        assertFalse(m.loadout.use(m,VirusRebuildEquipment.JAMMER));
        assertFalse(m.loadout.fireReserve(m));
        assertEquals(0f,m.loadout.reserveRemaining(),0.001f);
    }

    @Test public void phaseProvidesRealProtectionAndConsumesOnce() {
        VirusModel m=started(VirusRebuildEquipment.RAIL);
        assertTrue(m.loadout.use(m,VirusRebuildEquipment.PHASE));
        assertTrue(m.invulnerable>1.4f);
        assertFalse(m.loadout.use(m,VirusRebuildEquipment.PHASE));
        assertEquals(1,m.loadout.remaining(VirusRebuildEquipment.PHASE));
    }

    @Test public void jamOnlyAffectsVisibleSupportAndExploders() {
        VirusModel m=started(VirusRebuildEquipment.ARC);
        VirusModel.Virus healer=enemy(m,VirusModel.HEALER,210,325);
        VirusModel.Virus shield=enemy(m,VirusModel.SHIELD,235,350);
        VirusModel.Virus explosive=enemy(m,VirusModel.EXPLOSIVE,250,370);
        VirusModel.Virus offscreen=enemy(m,VirusModel.HEALER,200,-50);
        VirusModel.Virus basic=enemy(m,VirusModel.BASIC,150,330);
        assertTrue(m.loadout.use(m,VirusRebuildEquipment.JAMMER));
        for (VirusModel.Virus v:new VirusModel.Virus[]{healer,shield,explosive}) assertTrue(v.tactics.jam>3.4f);
        assertEquals(0f,offscreen.tactics.jam,0.001f);
        assertEquals(0f,basic.tactics.jam,0.001f);
        assertEquals(0,m.loadout.remaining(VirusRebuildEquipment.JAMMER));
    }

    @Test public void jammerBreaksRealInvulnerabilityTetherAndExposesTarget() {
        VirusModel m=started(VirusRebuildEquipment.ARC);
        VirusModel.Virus shield=enemy(m,VirusModel.SHIELD,195,345);
        VirusModel.Virus frontline=enemy(m,VirusModel.BASIC,180,400);
        shield.tactics.entered=.6f;
        m.roles.tick(m,.01f);
        assertSame(shield,m.roles.shieldSource(frontline));
        int target=m.viruses.indexOf(frontline);
        m.hit(target,40);
        assertEquals(1_000,frontline.hp);
        assertTrue(m.loadout.use(m,VirusRebuildEquipment.JAMMER));
        assertNull(m.roles.shieldSource(frontline));
        m.hit(target,40);
        assertEquals(960,frontline.hp);
    }

    @Test public void arcChoosesShieldOverCloserFrontlineAndHonorsCooldown() {
        VirusModel m=started(VirusRebuildEquipment.ARC);
        VirusModel.Virus shield=enemy(m,VirusModel.SHIELD,235,340);
        VirusModel.Virus frontline=enemy(m,VirusModel.BASIC,180,490);
        assertTrue(m.loadout.fireReserve(m));
        assertTrue(shield.hp<1_000);
        assertTrue(shield.tactics.jam>2.5f);
        assertEquals(1_000,frontline.hp);
        assertFalse(m.loadout.fireReserve(m));
        m.loadout.tick(m.loadout.reserveCooldown());
        assertTrue(m.loadout.fireReserve(m));
    }

    @Test public void railHitsTheColumnAndHeavyTakesExtraDamage() {
        VirusModel m=started(VirusRebuildEquipment.RAIL);
        VirusModel.Virus heavy=enemy(m,VirusModel.HEAVY,m.shipX,400);
        VirusModel.Virus basic=enemy(m,VirusModel.BASIC,m.shipX,350);
        VirusModel.Virus outside=enemy(m,VirusModel.BASIC,m.shipX+120,375);
        assertTrue(m.loadout.fireReserve(m));
        assertTrue(heavy.hp<basic.hp);
        assertTrue(basic.hp<1_000);
        assertEquals(1_000,outside.hp);
    }

    @Test public void cryoSlowsNearbyGroupButNotFarawayEnemies() {
        VirusModel m=started(VirusRebuildEquipment.CRYO);
        VirusModel.Virus first=enemy(m,VirusModel.BASIC,m.shipX,410);
        VirusModel.Virus nearby=enemy(m,VirusModel.BASIC,m.shipX+66,405);
        VirusModel.Virus outside=enemy(m,VirusModel.BASIC,m.shipX+135,340);
        assertTrue(m.loadout.fireReserve(m));
        assertTrue(first.reserveIce>=3.2f);
        assertTrue(nearby.reserveIce>=3.2f);
        assertTrue(nearby.hp<1_000);
        assertEquals(0f,outside.reserveIce,0.001f);
        assertEquals(1_000,outside.hp);
    }

    @Test public void clearBonusIsCappedAndRetryStartsFresh() {
        VirusModel m=started(VirusRebuildEquipment.ARC);
        enemy(m,VirusModel.EXPLOSIVE,190,385);
        assertTrue(m.loadout.use(m,VirusRebuildEquipment.JAMMER));
        assertTrue(m.loadout.fireReserve(m));
        m.loadout.onWaveCleared(false);
        assertEquals(0,m.loadout.remaining(VirusRebuildEquipment.JAMMER));
        m.loadout.onWaveCleared(true);
        assertEquals(1,m.loadout.remaining(VirusRebuildEquipment.JAMMER));
        float cooldown=m.loadout.reserveRemaining();
        m.loadout.onWaveCleared(true);
        assertEquals(cooldown-2f,m.loadout.reserveRemaining(),0.001f);
        assertEquals(1,m.loadout.remaining(VirusRebuildEquipment.JAMMER));
        m.loadout.begin(99);
        assertEquals(VirusRebuildEquipment.RAIL,m.loadout.reserveId());
        assertEquals(0f,m.loadout.reserveRemaining(),0.001f);
    }

    @Test public void fullDefensiveSetSuppliesTwoUsefulItemsAndRestocksWithinCapacity() {
        VirusModel m=started(VirusRebuildEquipment.ARC);
        m.loadout.begin(VirusRebuildEquipment.ARC,500);
        assertEquals(2,m.loadout.capacity(VirusRebuildEquipment.REPAIR));
        assertEquals(2,m.loadout.remaining(VirusRebuildEquipment.JAMMER));
        assertEquals(2,m.loadout.remaining(VirusRebuildEquipment.PHASE));
        enemy(m,VirusModel.HEALER,190,385);
        assertTrue(m.loadout.use(m,VirusRebuildEquipment.JAMMER));
        m.loadout.onWaveCleared(true);
        m.loadout.onWaveCleared(true);
        assertEquals(2,m.loadout.remaining(VirusRebuildEquipment.JAMMER));
        m.loadout.begin(VirusRebuildEquipment.ARC);
        assertEquals(1,m.loadout.capacity(VirusRebuildEquipment.JAMMER));
    }

    @Test public void powerComparesBuildsAndDoesNotFlickerWithConsumables() {
        VirusModel m=started(VirusRebuildEquipment.CRYO);
        long start=VirusRebuildEquipment.power(m);
        assertTrue(VirusRebuildEquipment.power(m,VirusRebuildEquipment.RAIL)>start);
        m.boost=9;
        assertTrue(m.loadout.use(m,VirusRebuildEquipment.PHASE));
        assertEquals(start,VirusRebuildEquipment.power(m));
        m.rate=10;
        assertTrue(VirusRebuildEquipment.power(m)>start);
        m.power=100;
        assertTrue(VirusRebuildEquipment.power(m)>start);
    }

    @Test public void actualActionStatesDistinguishPrepFullCooldownAndExhaustion() {
        VirusModel m=started(VirusRebuildEquipment.RAIL);
        VirusRebuildEquipment.Run run=m.loadout;
        m.spawned=0;
        assertEquals(VirusRebuildEquipment.ActionState.PREPARING,run.itemState(m,VirusRebuildEquipment.REPAIR));
        assertEquals(VirusRebuildEquipment.ActionState.PREPARING,run.reserveState(m));
        m.spawned=1;
        assertEquals(VirusRebuildEquipment.ActionState.REPAIR_FULL,run.itemState(m,VirusRebuildEquipment.REPAIR));
        assertEquals(VirusRebuildEquipment.ActionState.NO_TARGET,run.reserveState(m));
        m.shields--;
        enemy(m,VirusModel.BASIC,m.shipX,420);
        assertEquals(VirusRebuildEquipment.ActionState.READY,run.reserveState(m));
        assertTrue(run.fireReserve(m));
        assertEquals(VirusRebuildEquipment.ActionState.COOLDOWN,run.reserveState(m));
        assertEquals(VirusRebuildEquipment.ActionState.READY,run.itemState(m,VirusRebuildEquipment.REPAIR));
        assertTrue(run.use(m,VirusRebuildEquipment.REPAIR));
        assertEquals(VirusRebuildEquipment.ActionState.DEPLETED,run.itemState(m,VirusRebuildEquipment.REPAIR));
        assertEquals(VirusRebuildEquipment.ActionState.FIELD_RECOVERY,run.itemState(m,VirusRebuildEquipment.PHASE));
        run.tick(.51f);
        assertTrue(run.use(m,VirusRebuildEquipment.PHASE));
        assertEquals(VirusRebuildEquipment.ActionState.ALREADY_PHASED,run.itemState(m,VirusRebuildEquipment.PHASE));
        m.state=VirusModel.WON;
        assertEquals(VirusRebuildEquipment.ActionState.BATTLE_ENDED,run.reserveState(m));
    }

    @Test public void jammerDoesNotSpendOnSpentHealerCoolingTargetOrHiddenFoe() {
        VirusModel m=started(VirusRebuildEquipment.CRYO);
        VirusRebuildEquipment.Run run=m.loadout;
        enemy(m,VirusModel.HEALER,151,341).tactics.healCharges=0;
        enemy(m,VirusModel.EXPLOSIVE,150,360).tactics.spent=true;
        enemy(m,VirusModel.SHIELD,155,395).tactics.jam=1.5f;
        enemy(m,VirusModel.SHIELD,180,52);
        assertEquals(VirusRebuildEquipment.ActionState.NO_TARGET,run.itemState(m,VirusRebuildEquipment.JAMMER));
        assertFalse(run.use(m,VirusRebuildEquipment.JAMMER));
        assertEquals(1,run.remaining(VirusRebuildEquipment.JAMMER));
        VirusModel.Virus live=enemy(m,VirusModel.HEALER,161,372);
        assertEquals(VirusRebuildEquipment.ActionState.READY,run.itemState(m,VirusRebuildEquipment.JAMMER));
        assertTrue(run.use(m,VirusRebuildEquipment.JAMMER));
        assertTrue(live.tactics.jam>3.4f);
    }
}
