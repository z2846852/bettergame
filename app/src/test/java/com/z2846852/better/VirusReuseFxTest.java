package com.z2846852.better;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.assertFalse;

import java.io.File;
import java.io.RandomAccessFile;
import java.util.HashSet;
import java.util.Set;
import org.junit.Test;

public class VirusReuseFxTest {
    @Test public void packContainsEveryRuntimeFxAndNeverOverridesDangerRings() throws Exception {
        File dir = new File("src/main/assets/virus/reuse/fx");
        if (!dir.isDirectory()) dir = new File("app/src/main/assets/virus/reuse/fx");
        final Set<String> seen = new HashSet<>();
        for (int kind = 0; kind <= VirusModel.FX_BOSS_RUPTURE; kind++) {
            for (int stage = 1; stage <= 2; stage++) {
                String name = VirusReuseFx.filename(kind, VirusReuseFx.variant(stage));
                File file = new File(dir, name);
                if (!VirusReuseFx.supports(kind)) {
                    assertFalse("not a runtime decorative effect: " + name, file.exists());
                    continue;
                }
                assertTrue("duplicate route " + name, seen.add(name));
                assertTrue("missing atlas " + name, file.isFile() && file.length() > 0);
                try (RandomAccessFile in = new RandomAccessFile(file, "r")) {
                    assertEquals(0x52494646, in.readInt()); // RIFF
                    in.skipBytes(4);
                    assertEquals(0x57454250, in.readInt()); // WEBP
                }
            }
        }
        assertEquals(44, seen.size());
        assertFalse(VirusReuseFx.supports(VirusModel.FX_RING));
        assertFalse(VirusReuseFx.supports(VirusModel.FX_ENTRY));
        for (String file : dir.list()) {
            if (file.endsWith(".webp")) assertTrue("unused atlas " + file, seen.contains(file));
        }
    }

    @Test public void framesAreClampedAndVariedOnReusedStages() {
        assertEquals(0, VirusReuseFx.frame(1f, 1f));
        assertEquals(10, VirusReuseFx.frame(.5f, 1f));
        assertEquals(19, VirusReuseFx.frame(0, 1f));
        assertEquals(0, VirusReuseFx.frame(1.1f, 1f));
        assertEquals(19, VirusReuseFx.frame(-.1f, 1f));
        assertEquals(0, VirusReuseFx.frame(0f, 0f));
        for (int level = 1; level <= 150; level++) {
            assertEquals((level - 1) & 1, VirusReuseFx.variant(level));
        }
    }
}
