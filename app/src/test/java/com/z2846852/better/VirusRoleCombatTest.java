package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class VirusRoleCombatTest {
    private static VirusModel battle() {
        VirusModel game = new VirusModel();
        game.start(1, 1, 1, VirusModel.NONE, 1);
        game.rebuilt = true;
        return game;
    }

    private static VirusModel.Virus add(VirusModel game, int role, float x, float y, int hp) {
        VirusModel.Virus v = new VirusModel.Virus(x, y, 0, 0, 15, hp, 0, 0xFFFFFFFF);
        v.type = role;
        game.viruses.add(v);
        return v;
    }

    private static void tick(VirusModel game, int frames) {
        for (int i = 0; i < frames; i++) game.roles.tick(game, 1f / 60f);
    }

    private static void pop(VirusModel game, int frames) {
        for (int i = 0; i < frames; i++) game.roles.resolveDeaths(game, 1f / 60f);
    }

    @Test public void shieldIsRealButSourceBreaksItImmediately() {
        VirusModel g = battle();
        VirusModel.Virus emitter = add(g, VirusModel.SHIELD, 156, 128, 90);
        VirusModel.Virus protectedUnit = add(g, VirusModel.BASIC, 180, 192, 100);
        tick(g, 28);
        assertSame(emitter, g.roles.shieldSource(protectedUnit));
        assertNull(g.roles.shieldSource(emitter));
        g.hit(g.viruses.indexOf(protectedUnit), 1_000_000);
        assertEquals(100, protectedUnit.hp);
        assertTrue(g.viruses.contains(protectedUnit));
        assertTrue(protectedUnit.tactics.blocked > 0);
        g.hit(g.viruses.indexOf(emitter), 200);
        assertNull(g.roles.shieldSource(protectedUnit));
        g.hit(g.viruses.indexOf(protectedUnit), 23);
        assertEquals(77, protectedUnit.hp);
    }

    @Test public void shieldLinksOnlyTwoVisibleTargetsAndHasARecoveryWindow() {
        VirusModel g = battle();
        VirusModel.Virus emitter = add(g, VirusModel.SHIELD, 160, 110, 90);
        VirusModel.Virus nearest = add(g, VirusModel.HEAVY, 160, 145, 100);
        VirusModel.Virus second = add(g, VirusModel.FAST, 185, 160, 100);
        VirusModel.Virus third = add(g, VirusModel.BASIC, 220, 181, 100);
        VirusModel.Virus offscreen = add(g, VirusModel.BASIC, 160, 30, 100);
        VirusModel.Virus boss = add(g, VirusModel.BOSS, 161, 132, 100);
        tick(g, 28);
        assertSame(emitter, g.roles.shieldSource(nearest));
        assertSame(emitter, g.roles.shieldSource(second));
        assertNull(g.roles.shieldSource(third));
        assertNull(g.roles.shieldSource(offscreen));
        assertNull(g.roles.shieldSource(boss));
        tick(g, 135); // 2.72 seconds after entry, in the 1.10-second recovery.
        assertNull(g.roles.shieldSource(nearest));
        tick(g, 60);
        assertSame(emitter, g.roles.shieldSource(nearest));
    }

    @Test public void jammingDropsLinksBeforeNextTickAndEmittersNeverShieldOtherEmitters() {
        VirusModel g = battle();
        VirusModel.Virus first = add(g, VirusModel.SHIELD, 150, 110, 100);
        VirusModel.Virus second = add(g, VirusModel.SHIELD, 190, 110, 100);
        VirusModel.Virus target = add(g, VirusModel.HEALER, 160, 156, 100);
        tick(g, 28);
        assertSame(first, g.roles.shieldSource(target));
        assertNull(g.roles.shieldSource(first));
        assertNull(g.roles.shieldSource(second));
        VirusRoleCombat.jam(first, 1f);
        assertNull(g.roles.shieldSource(target));
        tick(g, 1);
        assertSame(second, g.roles.shieldSource(target));
        VirusRoleCombat.jam(second, 1f);
        g.hit(g.viruses.indexOf(target), 17);
        assertEquals(83, target.hp);
    }

    @Test public void healerPicksTwoMostWoundedNearbyAndNeverHealsSelf() {
        VirusModel g = battle();
        VirusModel.Virus source = add(g, VirusModel.HEALER, 180, 200, 100);
        VirusModel.Virus weak = add(g, VirusModel.FAST, 185, 210, 100);
        VirusModel.Virus nearlyFull = add(g, VirusModel.HEAVY, 200, 220, 100);
        VirusModel.Virus medium = add(g, VirusModel.BASIC, 200, 230, 100);
        VirusModel.Virus distant = add(g, VirusModel.BASIC, 180, 500, 100);
        VirusModel.Virus healerAlly = add(g, VirusModel.HEALER, 180, 244, 100);
        source.hp = 1; weak.hp = 20; nearlyFull.hp = 95; medium.hp = 61; distant.hp = 1; healerAlly.hp = 1;
        healerAlly.tactics.healCharges = 0;
        tick(g, 53);
        assertEquals(40, weak.hp);
        assertEquals(81, medium.hp);
        assertEquals(95, nearlyFull.hp);
        assertEquals(1, source.hp);
        assertEquals(1, distant.hp);
        assertEquals(1, healerAlly.hp);
        assertEquals(3, source.tactics.healCharges);
        assertTrue(source.tactics.healPulse > 0);
        assertTrue(weak.tactics.healed > 0);
    }

    @Test public void healClampsNearNumberCeilingAndCannotReplenishForever() {
        VirusModel g = battle();
        VirusModel.Virus source = add(g, VirusModel.HEALER, 180, 200, 100);
        VirusModel.Virus target = add(g, VirusModel.HEAVY, 200, 230, Integer.MAX_VALUE);
        target.hp = Integer.MAX_VALUE - 8;
        tick(g, 60);
        assertEquals(Integer.MAX_VALUE, target.hp);
        for (int i = 0; i < 3; i++) {
            target.hp = Integer.MAX_VALUE - 8;
            tick(g, 150);
            assertEquals(Integer.MAX_VALUE, target.hp);
        }
        target.hp = Integer.MAX_VALUE - 8;
        tick(g, 240);
        assertEquals(0, source.tactics.healCharges);
        assertEquals(Integer.MAX_VALUE - 8, target.hp);
    }

    @Test public void fuseWarnsThenHitsInsideButNeverTracksADodgingPlayer() {
        VirusModel g = battle();
        g.shipX = 180; g.shipY = 530;
        VirusModel.Virus source = add(g, VirusModel.EXPLOSIVE, 180, 440, 100);
        tick(g, 1);
        assertEquals(VirusRoleCombat.FUSE_SECONDS, source.tactics.charge, .001f);
        assertEquals(1, g.dodgeWarningSerial);
        tick(g, 50);
        assertEquals(0, g.damageSerial);
        tick(g, 2);
        assertTrue(source.tactics.spent);
        assertEquals(1, g.damageSerial);
        assertEquals(VirusModel.DAMAGE_EXPLOSIVE, g.lastDamage);
        tick(g, 100);
        assertEquals(1, g.damageSerial);

        VirusModel dodge = battle();
        dodge.shipX = 180; dodge.shipY = 530;
        VirusModel.Virus missed = add(dodge, VirusModel.EXPLOSIVE, 180, 440, 100);
        tick(dodge, 1);
        float warnedX = missed.tactics.blastX;
        dodge.shipX = 290;
        tick(dodge, 60);
        assertEquals(warnedX, missed.tactics.blastX, .001f);
        assertEquals(0, dodge.damageSerial);
        assertTrue(missed.tactics.spent);
    }

    @Test public void earlyFuseMarksAReadableLowerLaneWithoutFollowingTheShip() {
        VirusModel g = battle();
        g.shipX = 180; g.shipY = 535;
        VirusModel.Virus source = add(g, VirusModel.EXPLOSIVE, 226, 131, 100);
        tick(g, 1);
        assertEquals(VirusRoleCombat.FUSE_SECONDS, source.tactics.charge, .001f);
        assertEquals(200f, source.tactics.blastX, .001f);
        assertEquals(493f, source.tactics.blastY, .001f);
        g.shipY = 394;
        tick(g, 40);
        assertEquals(493f, source.tactics.blastY, .001f);
        assertEquals(0, g.damageSerial);
    }

    @Test public void jammingPausesFuseAndKillingTurnsItIntoDelayedFriendlyChain() {
        VirusModel g = battle();
        g.shipX = 180; g.shipY = 530;
        VirusModel.Virus source = add(g, VirusModel.EXPLOSIVE, 180, 420, 100);
        // Jam the nearby second exploder so this fixture isolates the friendly chain.
        VirusModel.Virus chain = add(g, VirusModel.EXPLOSIVE, 215, 350, 100);
        chain.hp = 21;
        VirusRoleCombat.jam(chain, 2f);
        VirusModel.Virus bystander = add(g, VirusModel.BASIC, 280, 394, 100);
        tick(g, 1);
        VirusRoleCombat.jam(source, 2f);
        tick(g, 70);
        assertEquals(VirusRoleCombat.FUSE_SECONDS, source.tactics.charge, .001f);
        g.hit(g.viruses.indexOf(source), 100);
        assertTrue(g.roles.hasPendingBlasts());
        assertEquals(0f, source.tactics.charge, .001f);
        pop(g, 8);
        assertEquals(21, chain.hp);
        pop(g, 5);
        assertFalse(g.viruses.contains(chain));
        assertTrue(g.roles.hasPendingBlasts());
        assertEquals(100, bystander.hp);
        pop(g, 13);
        assertEquals(65, bystander.hp);
        assertFalse(g.roles.hasPendingBlasts());
        assertEquals(0, g.damageSerial);
    }
}
