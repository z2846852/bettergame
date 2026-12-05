package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.assertEquals;

public class VersionHistoryTest {
    @Test public void firstInstallDoesNotInventAnEarlierVersion() {
        assertEquals("上次 — · 当前 0.6.35", VersionHistory.display(null, "0.6.35"));
    }

    @Test public void labelsUseTheObservedPreviousAndCurrentVersions() {
        assertEquals("上次 0.6.34 · 当前 0.6.35", VersionHistory.display("0.6.34", "0.6.35"));
    }
}
