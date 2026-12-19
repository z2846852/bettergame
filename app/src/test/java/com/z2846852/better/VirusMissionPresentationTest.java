package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public final class VirusMissionPresentationTest {
    @Test public void normalCampaignOnlyIncludingRemixes() {
        for (int level = 1; level <= VirusBalance.MAX_STAGE; level++) {
            for (int mode = VirusBalance.NORMAL; mode <= VirusBalance.CHALLENGE; mode++) {
                for (int wave = 0; wave <= 4; wave++) {
                    assertEquals(mode == VirusBalance.NORMAL && wave >= 1 && wave <= 3,
                            VirusMissionPresentation.hasFormation(level, mode, wave));
                }
            }
        }
        assertFalse(VirusMissionPresentation.hasFormation(0, VirusBalance.NORMAL, 1));
        assertFalse(VirusMissionPresentation.hasFormation(VirusBalance.MAX_STAGE + 1, VirusBalance.NORMAL, 1));
    }

    @Test public void formationWindowDoesNotReplaceTacticAndClampsMeter() {
        float open = 7.5f, close = open + VirusMissionPresentation.FORMATION_SECONDS;
        assertFalse(VirusMissionPresentation.canShowFormation(true, 2, close, open));
        assertFalse(VirusMissionPresentation.canShowFormation(false, 1, close, open));
        assertTrue(VirusMissionPresentation.canShowFormation(false, 2, close, open));
        assertTrue(VirusMissionPresentation.canShowFormation(false, 3, close, open));
        assertEquals(1f, VirusMissionPresentation.remaining(close, open - 1f), .00001f);
        assertFalse(VirusMissionPresentation.canShowFormation(false, 3, close, close));
        assertEquals(0f, VirusMissionPresentation.remaining(close, close + 1f), .00001f);
    }

    @Test public void formationLabelsAndCountdownAreReadableWithoutColor() {
        assertEquals("第 2 波 · 双翼", VirusMissionPresentation.formationTitle(2, "双翼"));
        assertEquals("敌群入场 1", VirusMissionPresentation.entryLine(0, ""));
        assertEquals("敌群入场 2  /  双翼", VirusMissionPresentation.entryLine(2, "双翼"));
    }
}
