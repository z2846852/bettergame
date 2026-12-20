package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class VirusRoleCombatTacticsTest {
    private static VirusModel start(float x, float y) {
        VirusModel g = new VirusModel();
        g.start(1, 1, 1, VirusModel.NONE, 1);
        g.rebuilt = true;
        g.shipX = x;
        g.shipY = y;
        return g;
    }

    private static VirusModel.Virus add(VirusModel g, int type, float x, float y, int hp, int lesson) {
        VirusModel.Virus v = new VirusModel.Virus(x, y, 0, 0, 15, hp, 0, 0xFFFFFFFF);
        v.type = type;
        v.tactics.lesson = lesson;
        g.viruses.add(v);
        return v;
    }

    private static void ticks(VirusModel g, int count) {
        for (int i = 0; i < count; i++) {
            g.roles.tick(g, 1f / 60f);
            g.roles.resolveDeaths(g, 1f / 60f);
        }
    }

    private static void hit(VirusModel g, VirusModel.Virus v, int damage) {
        g.hit(g.viruses.indexOf(v), damage);
    }

    @Test public void flyingTowardRearMedicChangesDamageAtSameGear() {
        VirusModel g = start(86, 535);
        VirusModel.Virus medic = add(g, VirusModel.HEALER, 86, 130, 50, VirusRoleCombat.LESSON_PURSUIT);
        VirusModel.Virus guard = add(g, VirusModel.HEAVY, 170, 214, 100, VirusRoleCombat.LESSON_PURSUIT);
        guard.hp = 42;
        ticks(g, 27);
        assertEquals(86, guard.hp);
        assertEquals(VirusRoleCombat.GUARD_REAR, g.roles.guardKind(medic));
        hit(g, medic, 16);
        assertEquals(50, medic.hp);
        g.shipX = 105;
        g.shipY = 265;
        ticks(g, 1);
        assertEquals(1, g.roles.pursuitBreaches);
        assertEquals(VirusRoleCombat.GUARD_NONE, g.roles.guardKind(medic));
        assertTrue(medic.tactics.jam > .72f);
        hit(g, medic, 16);
        assertEquals(34, medic.hp);
        g.shipY = 535;
        ticks(g, 80);
        assertEquals(VirusRoleCombat.GUARD_NONE, g.roles.guardKind(medic));
    }

    @Test public void medicSheltersRearButPatrolsAVisibleSidewaysDistance() {
        VirusModel g = start(180, 535);
        VirusModel.Virus medic = add(g, VirusModel.HEALER, 84, 134, 50, VirusRoleCombat.LESSON_PURSUIT);
        float min = medic.x, max = medic.x;
        for (int i = 0; i < 245; i++) {
            ticks(g, 1);
            medic.x += medic.vx * (1f / 60f);
            min = Math.min(min, medic.x);
            max = Math.max(max, medic.x);
        }
        assertTrue("patrol width: " + (max - min), max - min > 65f);
        assertTrue(min >= 45f && max <= 124f);
        assertTrue(g.roles.movementScale(medic) < .20f);
        assertEquals(0, g.roles.pursuitBreaches);
    }

    @Test public void casterNeedsSidePocketAtUsefulDepthOrAnInterrupt() {
        VirusModel g = start(130, 535);
        VirusModel.Virus caster = add(g, VirusModel.SHIELD, 130, 145, 50, VirusRoleCombat.LESSON_FLANK);
        VirusModel.Virus ward = add(g, VirusModel.HEAVY, 185, 204, 100, VirusRoleCombat.LESSON_FLANK);
        ticks(g, 16);
        assertSame(caster, g.roles.shieldSource(ward));
        hit(g, caster, 20);
        assertEquals(50, caster.hp);
        g.shipX = 220; // side alone while at bottom is not a flank
        ticks(g, 1);
        assertEquals(0, g.roles.flankBreaches);
        g.shipY = 337;
        ticks(g, 1);
        assertEquals(1, g.roles.flankBreaches);
        assertNull(g.roles.shieldSource(ward));
        g.shipX = 130; // return to the firing line; opening stays long enough to act
        ticks(g, 45);
        hit(g, caster, 20);
        assertEquals(30, caster.hp);
        VirusRoleCombat.jam(caster, 3f);
        ticks(g, 138);
        assertNull(g.roles.shieldSource(ward));
        hit(g, caster, 20);
        assertEquals(10, caster.hp);
    }

    @Test public void stockJammerDropsFrontArmorAndLinksImmediately() {
        VirusModel g = start(140, 535);
        g.loadout.begin(VirusRebuildEquipment.RAIL);
        VirusModel.Virus caster = add(g, VirusModel.SHIELD, 140, 144, 50, VirusRoleCombat.LESSON_FLANK);
        VirusModel.Virus ward = add(g, VirusModel.HEAVY, 177, 205, 100, VirusRoleCombat.LESSON_FLANK);
        ticks(g, 15);
        assertSame(caster, g.roles.shieldSource(ward));
        assertTrue(g.loadout.use(g, VirusRebuildEquipment.JAMMER));
        assertNull(g.roles.shieldSource(ward));
        hit(g, caster, 11);
        assertEquals(39, caster.hp);
    }

    @Test public void luredBombBreaksRealArmorAndPlayerCanEscapeAtFullWarning() {
        VirusModel g = start(168, 535);
        VirusModel.Virus source = add(g, VirusModel.EXPLOSIVE, 122, 164, 64, VirusRoleCombat.LESSON_BAIT);
        VirusModel.Virus left = add(g, VirusModel.HEAVY, 158, 220, 100, VirusRoleCombat.LESSON_BAIT);
        VirusModel.Virus right = add(g, VirusModel.HEAVY, 199, 217, 100, VirusRoleCombat.LESSON_BAIT);
        ticks(g, 12);
        assertTrue(g.roles.baitReady(source));
        assertEquals(0, g.roles.baitMarks);
        hit(g, left, 16);
        assertEquals(100, left.hp);
        g.shipY = 276;
        ticks(g, 1);
        assertEquals(VirusRoleCombat.BAIT_FUSE_SECONDS, source.tactics.charge, .001f);
        assertEquals(1, g.roles.baitMarks);
        float pinnedX = source.tactics.blastX;
        float pinnedY = source.tactics.blastY;
        g.shipX = 285;
        ticks(g, 52);
        assertEquals(pinnedX, source.tactics.blastX, .001f);
        assertEquals(pinnedY, source.tactics.blastY, .001f);
        assertEquals(100, left.hp);
        ticks(g, 8);
        assertEquals(2, g.roles.shellsBroken);
        assertEquals(144, g.roles.directionalDamage);
        assertEquals(28, left.hp);
        assertEquals(28, right.hp);
        assertEquals(0, g.damageSerial);
        hit(g, left, 16);
        assertEquals(12, left.hp);
    }

    @Test public void destroyingAfterArmingUsesMarkerButPrematureKillDoesNotCrackPlating() {
        VirusModel g = start(168, 535);
        VirusModel.Virus first = add(g, VirusModel.EXPLOSIVE, 122, 164, 50, VirusRoleCombat.LESSON_BAIT);
        VirusModel.Virus armor = add(g, VirusModel.HEAVY, 158, 220, 100, VirusRoleCombat.LESSON_BAIT);
        ticks(g, 1);
        hit(g, first, 99);
        ticks(g, 14);
        assertEquals(100, armor.hp);
        assertEquals(0, g.roles.shellsBroken);
        VirusModel.Virus second = add(g, VirusModel.EXPLOSIVE, 122, 164, 50, VirusRoleCombat.LESSON_BAIT);
        g.shipY = 276;
        ticks(g, 1);
        assertTrue(second.tactics.baitAimed);
        hit(g, second, 99);
        ticks(g, 14);
        assertEquals(1, g.roles.shellsBroken);
        assertEquals(28, armor.hp);
        assertEquals(0, g.damageSerial);
        assertFalse(g.roles.hasPendingBlasts());
    }

    @Test public void waitingEventuallyUnlocksEveryGuardNoSoftlock() {
        VirusModel g = start(340, 575);
        VirusModel.Virus medic = add(g, VirusModel.HEALER, 80, 120, 50, VirusRoleCombat.LESSON_PURSUIT);
        VirusModel.Virus caster = add(g, VirusModel.SHIELD, 80, 150, 50, VirusRoleCombat.LESSON_FLANK);
        VirusModel.Virus armor = add(g, VirusModel.HEAVY, 165, 208, 100, VirusRoleCombat.LESSON_BAIT);
        ticks(g, 20);
        assertEquals(VirusRoleCombat.GUARD_REAR, g.roles.guardKind(medic));
        assertEquals(VirusRoleCombat.GUARD_CASTER, g.roles.guardKind(caster));
        assertEquals(VirusRoleCombat.GUARD_BLAST_SHELL, g.roles.guardKind(armor));
        assertTrue(g.roles.guardSeconds(caster) > 10f);
        ticks(g, 740);
        assertEquals(VirusRoleCombat.GUARD_NONE, g.roles.guardKind(medic));
        assertEquals(VirusRoleCombat.GUARD_NONE, g.roles.guardKind(caster));
        assertEquals(VirusRoleCombat.GUARD_NONE, g.roles.guardKind(armor));
        assertEquals(0, g.roles.pursuitBreaches + g.roles.flankBreaches + g.roles.shellsBroken);
        hit(g, medic, 6);
        hit(g, caster, 6);
        hit(g, armor, 6);
        assertEquals(44, medic.hp);
        assertEquals(44, caster.hp);
        assertEquals(94, armor.hp);
    }
}
