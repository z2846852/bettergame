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

    @Test public void skipSuppressesHintsWithoutLosingAnUnseenOrRequestedBriefing() {
        for(int initial:new int[]{VirusGuide.NEW,VirusGuide.REPLAY_PENDING,VirusGuide.SEEN}){
            int skipped=VirusGuide.setHints(initial,false);
            assertFalse(VirusGuide.hintsEnabled(skipped));
            assertFalse(VirusGuide.shouldBriefBeforeLaunch(skipped,false,1,0));
            assertEquals(skipped,VirusGuide.setHints(skipped,false));
            int restored=VirusGuide.setHints(skipped,true);
            assertEquals(initial,restored);
            assertEquals(initial!=VirusGuide.SEEN,VirusGuide.shouldBriefBeforeLaunch(restored,false,1,0));
        }
        assertEquals(VirusGuide.SEEN,VirusGuide.setHints(VirusGuide.SKIPPED,true));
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
