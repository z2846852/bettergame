package com.z2846852.better;

import org.junit.Test;

import static org.junit.Assert.*;

public class VirusStageChallengeTest {
    private static VirusStageChallenge begin(int stage, float x, float y) {
        VirusStageChallenge c = new VirusStageChallenge();
        c.reset(stage);
        assertEquals(VirusStageChallenge.EVENT_START, c.step(.02f, 3, true, x, y, 0, 0));
        return c;
    }

    private static void tick(VirusStageChallenge c, int n, float x, float y, int kills, int damage) {
        for (int i = 0; i < n; i++) c.step(.02f, 3, true, x, y, kills, damage);
    }

    @Test public void tutorialAndBossCannotArmEarly() {
        VirusStageChallenge c = new VirusStageChallenge();
        c.reset(1);
        assertEquals(VirusStageChallenge.EVENT_NONE, c.step(.02f, 3, true, 180, 500, 0, 0));
        c.reset(5);
        assertEquals(VirusStageChallenge.EVENT_NONE, c.step(.02f, 2, true, 180, 500, 0, 0));
        assertEquals(VirusStageChallenge.EVENT_NONE, c.step(.02f, 3, false, 180, 500, 0, 0));
        assertEquals(VirusStageChallenge.EVENT_START, c.step(.02f, 3, true, 180, 500, 0, 0));
        assertEquals(VirusStageChallenge.SWITCH, c.kind);
    }

    @Test public void scanWaitsForDeadlineAndChecksWholeHull() {
        VirusStageChallenge pass = begin(2, 82, 530);
        assertTrue(pass.x1 > 180);
        tick(pass, 85, 280, 530, 0, 0);
        assertEquals(VirusStageChallenge.PHASE_ACTIVE, pass.phase);
        assertEquals(VirusStageChallenge.EVENT_START, pass.lastEvent);
        tick(pass, 47, 280, 530, 0, 0);
        assertEquals(VirusStageChallenge.EVENT_WON, pass.lastEvent);

        VirusStageChallenge graze = begin(2, 82, 530);
        tick(graze, 132, graze.x1 + 4, 530, 0, 0);
        assertEquals(VirusStageChallenge.EVENT_MISSED, graze.lastEvent);
        int serial = graze.serial;
        tick(graze, 240, 280, 530, 20, 0);
        assertEquals(serial, graze.serial);
        assertEquals(VirusStageChallenge.PHASE_DONE, graze.phase);

        VirusStageChallenge early = begin(2, 82, 530);
        tick(early, 85, 280, 530, 0, 0);
        tick(early, 47, 82, 530, 0, 0);
        assertEquals(VirusStageChallenge.EVENT_MISSED, early.lastEvent);
    }

    @Test public void combatNeedsNewKillsAndNoActualDamage() {
        VirusStageChallenge pass = begin(3, 180, 535);
        tick(pass, 75, 180, 535, 7, 5);
        assertEquals(VirusStageChallenge.PHASE_ACTIVE, pass.phase);
        assertEquals(0f, pass.progress, .001f);
        assertEquals(VirusStageChallenge.EVENT_CHECKPOINT, pass.step(.02f, 3, true, 180, 535, 9, 5));
        assertEquals(VirusStageChallenge.EVENT_NONE, pass.step(.02f, 3, true, 180, 535, 9, 5));
        assertEquals(VirusStageChallenge.EVENT_WON, pass.step(.02f, 3, true, 180, 535, 10, 5));

        VirusStageChallenge hit = begin(3, 180, 535);
        tick(hit, 75, 180, 535, 7, 5);
        assertEquals(VirusStageChallenge.EVENT_MISSED, hit.step(.02f, 3, true, 180, 535, 10, 6));

        VirusStageChallenge timedOut = begin(3, 180, 535);
        tick(timedOut, 320, 180, 535, 7, 0);
        assertEquals(VirusStageChallenge.EVENT_MISSED, timedOut.lastEvent);
    }

    @Test public void identicalRunCanCommitEitherPlanButNotBoth() {
        VirusStageChallenge upper = begin(4, 180, 535), lower = begin(4, 180, 535);
        for (VirusStageChallenge c : new VirusStageChallenge[]{upper, lower}) {
            tick(c, 85, 180, 535, 0, 0);
            assertFalse(c.choiceArmed);
            assertEquals(VirusStageChallenge.EVENT_START, c.lastEvent);
            tick(c, 1, 180, 442, 0, 0);
            assertTrue(c.choiceArmed);
        }
        tick(upper, 10, 180, 330, 0, 0);
        tick(upper, 10, 180, 535, 0, 0);
        assertEquals(0, upper.choice);
        tick(upper, 30, 180, 330, 0, 0);
        tick(lower, 30, 180, 535, 0, 0);
        assertEquals(VirusStageChallenge.CHOICE_ATTACK, upper.choice);
        assertEquals(VirusStageChallenge.CHOICE_DEFENSE, lower.choice);
        assertEquals(VirusStageChallenge.EVENT_WON, upper.lastEvent);
        assertEquals(VirusStageChallenge.EVENT_WON, lower.lastEvent);
        tick(upper, 110, 180, 535, 0, 0);
        assertEquals(VirusStageChallenge.CHOICE_ATTACK, upper.choice);
        assertEquals(3, upper.serial); // start, checkpoint, won
    }

    @Test public void idleShipCannotAutoClaimRetreatAndResetClearsAttempt() {
        VirusStageChallenge c = begin(4, 180, 535);
        tick(c, 290, 180, 535, 0, 0);
        assertEquals(VirusStageChallenge.EVENT_MISSED, c.lastEvent);
        assertEquals(0, c.choice);
        c.reset(2);
        assertEquals(VirusStageChallenge.PHASE_IDLE, c.phase);
        assertEquals(0, c.serial);
        assertFalse(c.choiceArmed);
        assertEquals(VirusStageChallenge.CATCH, c.kind);
    }
}
