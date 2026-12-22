package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public final class VirusSortieIntelTest {
    @Test public void openingContactCountAlwaysMatchesAuthoredSpawns() {
        for (int s=1; s<=VirusStagePlan.MAX_STAGE; s++) for (int m=0; m<VirusBalance.MODES.length; m++) {
            VirusStagePlan.Wave opening = VirusStagePlan.plan(s,m).waves.get(0);
            String desc = VirusSortieIntel.contacts(opening);
            int count=0;
            for (String group:desc.split("\\s*/\\s*")) {
                int split = group.lastIndexOf('×');
                assertTrue("level " + s + ": " + group, split > 0);
                count += Integer.parseInt(group.substring(split+1));
            }
            assertEquals("level " + s, opening.spawns.size(), count);
        }
    }
    @Test public void firstFlightGetsInlineHintsNotMandatoryReplay() {
        assertTrue(VirusGuide.inlineBrief(VirusGuide.NEW,false,1,0));
        assertFalse(VirusGuide.inlineBrief(VirusGuide.NEW,true,1,0));
        assertFalse(VirusGuide.inlineBrief(VirusGuide.SEEN,false,1,0));
        assertFalse(VirusGuide.inlineBrief(VirusGuide.SKIPPED_NEW,false,1,0));
        assertFalse(VirusGuide.inlineBrief(VirusGuide.REPLAY_PENDING,false,1,0));
    }
}
