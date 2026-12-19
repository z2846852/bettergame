package com.z2846852.better;

import static org.junit.Assert.*;
import org.junit.Test;

public final class VirusGuideTest {
    @Test public void freshCampaignIsBriefedButReturningPlayersAndSandboxAreNotInterrupted() {
        assertTrue(VirusGuide.shouldBriefBeforeLaunch(VirusGuide.NEW, false, 1, 0));
        assertFalse(VirusGuide.shouldBriefBeforeLaunch(VirusGuide.NEW, true, 1, 0));
        assertFalse(VirusGuide.shouldBriefBeforeLaunch(VirusGuide.NEW, false, 14, 20));
        assertFalse(VirusGuide.shouldBriefBeforeLaunch(VirusGuide.NEW, false, 1, 3));
        assertFalse(VirusGuide.shouldBriefBeforeLaunch(VirusGuide.SEEN, false, 1, 0));
    }

    @Test public void skipSuppressesFutureHintsAndOptingBackInDoesNotForceTheIntro() {
        int skipped = VirusGuide.setHints(VirusGuide.REPLAY_PENDING, false);
        assertEquals(VirusGuide.SKIPPED, skipped);
        assertFalse(VirusGuide.shouldBriefBeforeLaunch(skipped, false, 1, 0));
        assertFalse(VirusGuide.hintsEnabled(skipped));
        int enabled = VirusGuide.setHints(skipped, true);
        assertTrue(VirusGuide.hintsEnabled(enabled));
        assertFalse(VirusGuide.shouldBriefBeforeLaunch(enabled, false, 1, 0));
    }

    @Test public void explicitReplayAllowsAnExperiencedPlayerToSeeTheIntroAgain() {
        assertTrue(VirusGuide.shouldBriefBeforeLaunch(VirusGuide.REPLAY_PENDING, false, 70, 90));
        assertTrue(VirusGuide.hintsEnabled(VirusGuide.REPLAY_PENDING));
        assertEquals(VirusGuide.REPLAY_PENDING, VirusGuide.setHints(VirusGuide.REPLAY_PENDING, true));
        assertEquals(VirusGuide.NEW, VirusGuide.status(99));
    }

    @Test public void eachActualSecondaryHasAShortDescription() {
        assertEquals("", VirusGuide.detailForWeapon(VirusModel.NONE));
        for (int weapon = VirusModel.SPREAD; weapon <= VirusModel.BLADE; weapon++) {
            assertFalse(VirusGuide.detailForWeapon(weapon).isEmpty());
        }
    }
}
