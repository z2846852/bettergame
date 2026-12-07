package com.z2846852.better

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BetterFeatureTest {
    @Test fun launcherRoutesHaveStableFeatureIds() {
        val source = listOf("virus", "webgames", "puzzle_parking", "puzzle_ants", "puzzle_shove", "physics", "arcade", "maze", "orbit")
        val expected = listOf("open_virus", "open_offline_library", "open_parking", "open_ants", "open_sokoban", "open_1024", "open_arcade", "open_maze", "open_orbit")
        assertEquals(expected, source.map { BetterFeature.byMode(it)?.key() })
        assertEquals(expected.toSet().size, BetterFeature.entries.size)
    }

    @Test fun unknownOrRawInputNeverBecomesAFeature() {
        for (mode in listOf("", "PARKING", "folder/parking", "old_mode", "http://localhost:3000/")) {
            assertNull(BetterFeature.byMode(mode))
        }
    }
}
