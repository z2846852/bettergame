package com.z2846852.better;

import java.util.HashSet;
import java.util.Set;

import org.junit.Test;

import static org.junit.Assert.*;

public final class VirusStagePlanTest {
    @Test public void all150DistinctByOrderedRoleAndFormationEvenWithoutHpOrTime() {
        Set<String> seen = new HashSet<>();
        for (int stage = 1; stage <= VirusStagePlan.MAX_STAGE; stage++) {
            VirusStagePlan plan = VirusStagePlan.plan(stage, 0);
            String fingerprint = signature(plan);
            assertTrue("duplicate stage " + stage + ": " + fingerprint, seen.add(fingerprint));
            assertEquals(fingerprint, signature(VirusStagePlan.plan(stage, 0)));
            assertEquals("harder mode retains teachable roles", fingerprint, signature(VirusStagePlan.plan(stage, 2)));
            assertTrue("expected opening and closing beat at stage " + stage, plan.waves.size() >= 2);
        }
        assertEquals(150, seen.size());
    }

    @Test public void exactVisibleRosterTotalsNeverOverflowAnIntByAccident() {
        for (int stage = 1; stage <= VirusStagePlan.MAX_STAGE; stage++) {
            long unit = VirusStagePlan.hpUnit(stage);
            assertTrue(unit > 0);
            for (int mode = 0; mode <= 4; mode++) {
                VirusStagePlan plan = VirusStagePlan.plan(stage, mode);
                long direct = 0;
                int count = 0;
                int bosses = 0;
                for (int i = 0; i < plan.waves.size(); i++) {
                    VirusStagePlan.Wave wave = plan.waves.get(i);
                    assertEquals(i + 1, wave.index);
                    assertFalse(wave.spawns.isEmpty());
                    int before = -1;
                    long subtotal = 0;
                    for (VirusStagePlan.Spawn s : wave.spawns) {
                        assertTrue(s.atMs >= 850);
                        assertTrue(s.atMs < 12_000);
                        assertTrue(s.atMs >= before);
                        assertTrue(s.lane >= .1f && s.lane <= .9f);
                        assertTrue(s.speedScale >= .8f && s.speedScale <= 1.15f);
                        assertTrue(s.hp > 0L);
                        assertEquals(0L, s.hp % unit);
                        assertTrue(s.hp / unit < 7000L);
                        assertTrue(s.role == 0 || s.role == 1 || s.role == 2
                                || s.role == 4 || s.role == 5 || s.role == 6 || s.role == 7);
                        if (s.role == 7) {
                            assertEquals(plan.waves.size() - 1, i);
                            bosses++;
                        }
                        before = s.atMs;
                        subtotal = Math.addExact(subtotal, s.hp);
                        count++;
                    }
                    assertEquals(subtotal, wave.totalHp);
                    direct = Math.addExact(direct, subtotal);
                }
                assertEquals(stage % 5 == 0 ? 1 : 0, bosses);
                assertEquals(direct, plan.totalHp);
                assertEquals(count, plan.enemyCount);
            }
        }
        assertTrue(VirusStagePlan.plan(150, 0).totalHp >= 1_000_000_000_000L);
        assertTrue(VirusStagePlan.plan(1, 0).totalHp >= 250L);
        assertTrue(VirusStagePlan.plan(1, 0).totalHp < 560L);
        assertTrue(VirusStagePlan.plan(20, 2).totalHp > VirusStagePlan.plan(20, 0).totalHp);
        assertEquals(1, VirusStagePlan.plan(0, -7).stage);
        assertEquals(150, VirusStagePlan.plan(Integer.MAX_VALUE, 0).stage);
    }

    @Test public void openingSeparatesNewThreatsThenCombinesThem() {
        assertEquals(set(0, 2, 4), roles(VirusStagePlan.plan(1, 0).waves.get(0)));
        assertEquals(set(0, 2, 5), roles(VirusStagePlan.plan(2, 0).waves.get(0)));
        assertEquals(set(0, 2, 6), roles(VirusStagePlan.plan(3, 0).waves.get(0)));
        assertEquals(set(0, 4), roles(VirusStagePlan.plan(4, 0).waves.get(0)));
        assertEquals(set(7), roles(VirusStagePlan.plan(5, 0).waves.get(1)));
        assertEquals(set(0, 5), roles(VirusStagePlan.plan(6, 0).waves.get(0)));
        assertEquals(set(0, 2), roles(VirusStagePlan.plan(7, 0).waves.get(0)));
        assertTrue(VirusStagePlan.plan(8, 0).waves.stream().anyMatch(w -> {
            Set<Integer> r = roles(w);
            return r.contains(4) && r.contains(5);
        }));
        assertTrue(VirusStagePlan.plan(1, 0).waves.get(0).spawns.get(0).atMs >= 2200);
        VirusStagePlan.Spawn explosive = VirusStagePlan.plan(3, 0).waves.get(0).spawns.stream()
                .filter(s -> s.role == 6).findFirst().get();
        assertTrue(Math.abs(explosive.lane - .5f) >= .14f);
        VirusStagePlan.Spawn healer = VirusStagePlan.plan(4, 0).waves.get(0).spawns.get(0);
        assertEquals(4, healer.role);
        assertTrue(Math.abs(healer.lane - .5f) >= .2f);
        VirusStagePlan.Spawn shielder = VirusStagePlan.plan(6, 0).waves.get(0).spawns
                .stream().filter(s -> s.role == 5).findFirst().get();
        assertTrue(Math.abs(shielder.lane - .5f) >= .15f);
    }

    @Test public void supportPacksGiveEveryProviderAtLeastOneNearbyNonProviderToSupport() {
        for (int stage = 1; stage <= VirusStagePlan.MAX_STAGE; stage++) {
            for (VirusStagePlan.Wave wave : VirusStagePlan.plan(stage, 0).waves) {
                for (VirusStagePlan.Spawn source : wave.spawns) {
                    if (source.role != 4 && source.role != 5) continue;
                    assertTrue("unusable support in stage " + stage + " wave " + wave.index,
                            wave.spawns.stream().anyMatch(e -> e != source && e.role != 5 && e.role != 4
                                    && Math.abs(e.lane - source.lane) <= .34f
                                    && Math.abs(e.atMs - source.atMs)
                                       <= (wave.encounter == VirusStagePlan.LESSON_PURSUIT ? 1000 : 810)));
                }
            }
        }
    }

    @Test public void breathingBeatsReallySeparateArrivalsAndLaneGeometryReallyChanges() {
        VirusStagePlan p = VirusStagePlan.plan(132, 0);
        assertTrue(p.waves.get(1).spawns.stream().map(s -> s.formation).distinct().count() >= 2);
        assertTrue(p.waves.get(1).spawns.stream().anyMatch(s -> s.drift > 0));
        boolean longBeat = false;
        int previous = -1;
        for (VirusStagePlan.Spawn s : p.waves.get(1).spawns) {
            if (previous >= 0 && s.atMs - previous >= 1000) longBeat = true;
            previous = s.atMs;
        }
        assertTrue(longBeat);
    }

    @Test public void tacticalGeometryAlwaysMakesThePriorityReadable() {
        for (int stage = 1; stage <= VirusStagePlan.MAX_STAGE; stage++) {
            VirusStagePlan plan = VirusStagePlan.plan(stage, 0);
            for (VirusStagePlan.Wave wave : plan.waves) {
                if (wave.encounter == VirusStagePlan.LESSON_NONE) continue;
                int sourceRole = wave.encounter == VirusStagePlan.LESSON_PURSUIT ? 4
                        : wave.encounter == VirusStagePlan.LESSON_FLANK ? 5 : 6;
                VirusStagePlan.Spawn source = wave.spawns.stream().filter(s -> s.role == sourceRole)
                        .findFirst().orElseThrow(AssertionError::new);
                assertTrue(Math.abs(source.lane - .5f) >= .14f);
                for (VirusStagePlan.Spawn spawn : wave.spawns) {
                    assertEquals(wave.encounter, spawn.encounter);
                    assertEquals(wave.index, spawn.group);
                }
                assertTrue(wave.spawns.stream().anyMatch(s -> s.role == 2 && s.hp > source.hp));
                if (sourceRole == 4) {
                    assertTrue(wave.spawns.stream().anyMatch(s -> s.role == 2 && s.atMs + 800 <= source.atMs));
                } else if (sourceRole == 5) {
                    assertTrue(wave.spawns.stream().anyMatch(s -> s.role == 2 && s.atMs >= source.atMs + 300));
                } else {
                    assertEquals(2, wave.spawns.stream().filter(s -> s.role == 2
                            && Math.abs(s.lane - source.lane) * 360f <= 78f).count());
                }
            }
        }
        for (int lesson = 1; lesson <= 3; lesson++) {
            VirusStagePlan plan = VirusStagePlan.plan(lesson, 0);
            int kind = lesson;
            assertTrue(plan.waves.stream().allMatch(w -> w.encounter == kind));
        }
        assertEquals(VirusStagePlan.LESSON_PURSUIT, VirusStagePlan.plan(9, 0).waves.get(0).encounter);
        assertEquals(VirusStagePlan.LESSON_BAIT, VirusStagePlan.plan(9, 0).waves.get(1).encounter);
        assertEquals(VirusStagePlan.LESSON_FLANK, VirusStagePlan.plan(9, 0).waves.get(2).encounter);
        assertEquals(VirusStagePlan.LESSON_BAIT, VirusStagePlan.plan(144, 0).waves.get(0).encounter);
    }

    @Test public void listsAreImmutable() {
        VirusStagePlan p = VirusStagePlan.plan(12, 0);
        try {
            p.waves.clear();
            fail("mutable wave list");
        } catch (UnsupportedOperationException expected) {}
        try {
            p.waves.get(0).spawns.clear();
            fail("mutable spawn list");
        } catch (UnsupportedOperationException expected) {}
    }

    private static String signature(VirusStagePlan plan) {
        StringBuilder b = new StringBuilder();
        for (VirusStagePlan.Wave w : plan.waves) {
            b.append('|');
            for (VirusStagePlan.Spawn s : w.spawns) b.append((char) ('A' + s.formation)).append(s.role);
        }
        return b.toString();
    }

    private static Set<Integer> roles(VirusStagePlan p) {
        Set<Integer> out = new HashSet<>();
        for (VirusStagePlan.Wave w : p.waves) out.addAll(roles(w));
        return out;
    }

    private static Set<Integer> roles(VirusStagePlan.Wave w) {
        Set<Integer> out = new HashSet<>();
        for (VirusStagePlan.Spawn s : w.spawns) out.add(s.role);
        return out;
    }

    private static Set<Integer> set(int... positions) {
        Set<Integer> out = new HashSet<>();
        for (int p : positions) out.add(p);
        return out;
    }
}
