package com.z2846852.better;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.RandomAccessFile;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.Test;

public final class VirusReuseActorArtTest {
    private static File actorDir() {
        File dir = new File("src/main/assets/virus/reuse/actors");
        return dir.isDirectory() ? dir : new File("app/src/main/assets/virus/reuse/actors");
    }

    private static final int[] TYPES = {VirusModel.BASIC, VirusModel.FAST, VirusModel.HEAVY,
            VirusModel.SPLIT, VirusModel.HEALER, VirusModel.SHIELD, VirusModel.EXPLOSIVE, VirusModel.SUMMONER};

    @Test public void allActorsResolveToExactlyOneBundledAtlasPerState() throws Exception {
        File dir = actorDir();
        List<String> expected = new ArrayList<>();
        for (int type : TYPES) expected.add(VirusReuseActorArt.enemyFile(type));
        for (int kind = 0; kind < 8; kind++) for (int phase = 0; phase <= 1; phase++)
            expected.add(VirusReuseActorArt.bossFile(kind, phase));
        for (int skin = 0; skin < 4; skin++) for (int boost = 0; boost <= 1; boost++)
            expected.add(VirusReuseActorArt.shipFile(skin, boost));
        assertEquals(32, new HashSet<>(expected).size());
        String[] sheetNames = dir.list((where, name) -> name.endsWith(".webp"));
        assertTrue("missing actor atlas directory", sheetNames != null);
        assertEquals("unrouted or absent sheet", new HashSet<>(expected), Set.of(sheetNames));
        for (String name : expected) {
            try (RandomAccessFile file = new RandomAccessFile(new File(dir, name), "r")) {
                assertEquals(name + " wrong RIFF signature", 0x52494646, file.readInt());
                file.skipBytes(4);
                assertEquals(name + " wrong WebP signature", 0x57454250, file.readInt());
            }
        }
    }

    private static void seen(Map<String, Set<Integer>> routes, String name, int visit) {
        routes.computeIfAbsent(name, unused -> new HashSet<>()).add(visit);
    }

    @Test public void actualNormalBattlesAndReplaysUseEveryActorState() {
        Map<String, Set<Integer>> routes = new HashMap<>();
        boolean earlyEnemy = false;
        int[][] builds = {{VirusModel.SPREAD, VirusModel.FISSION}, {VirusModel.CHAIN, VirusModel.FROST}};
        for (int[] build : builds) for (int level = 1; level <= 85; level++) {
          int replays = level <= 40 && level % 5 == 0 ? 2 : 1;
          for (int replay = 0; replay < replays; replay++) {
            // Normal replay is a fresh model, not reuse of one marked actor object.
            int visit = level * 100 + build[0] * 10 + replay;
            VirusModel game = new VirusModel();
            int power = level < 6 ? 1 : Math.max(3, Math.min(40, level / 3));
            game.start(level, power, level < 6 ? 1 : 20, build[0], 22);
            game.configure(VirusBalance.NORMAL, build[1], 22, 10, false);
            game.equip(new VirusGear.Stats());
            game.random.setSeed(53671 + level * 37 + build[0]);
            // QA survivability only: no enemies added, boosts set, or boss phases forced.
            game.shields = 50;
            boolean boost = false;
            for (int tick = 0; tick < 60 * (level > 30 ? 105 : 70) && game.state == VirusModel.RUNNING; tick++) {
                float target = VirusModel.W / 2 + (float) Math.sin(tick / 45.0) * 145f;
                VirusModel.Virus goal = null;
                for (VirusModel.Virus actor : game.viruses) {
                    if (actor.y < 57) continue;
                    if (goal == null || actor.type == VirusModel.BOSS
                            || actor.y > goal.y && goal.type != VirusModel.BOSS) goal = actor;
                }
                if (goal != null) target = goal.x;
                if (tick == 210 || tick == 540) game.skill(0);
                if (tick == 750) game.skill(2);
                game.aim(target, VirusModel.H - 70);
                game.step(1f / 60);
                for (VirusModel.Virus actor : game.viruses) {
                    if (actor.y + actor.r < 44 || actor.y - actor.r > VirusModel.H) continue;
                    if (level <= 5 && actor.type != VirusModel.BOSS) earlyEnemy = true;
                    if (actor.type == VirusModel.BOSS) {
                        seen(routes, VirusReuseActorArt.bossFile(actor.bossKind, actor.phase > 0 ? 1 : 0), visit);
                    } else {
                        seen(routes, VirusReuseActorArt.enemyFile(actor.type), visit);
                    }
                }
                boost |= game.boost > 0;
            }
            // Ship choice is cosmetic: test each eligible production selector on the same live run.
            for (int skin = 0; skin < 4; skin++) {
                seen(routes, VirusReuseActorArt.shipFile(skin, 0), visit);
                if (boost) seen(routes, VirusReuseActorArt.shipFile(skin, 1), visit);
            }
          }
        }
        assertTrue("nothing new was visible in the first five stages", earlyEnemy);
        assertEquals("unreachable actor states: " + routes.keySet(), 32, routes.size());
        for (Map.Entry<String, Set<Integer>> seen : routes.entrySet()) {
            assertTrue("no recurring route for " + seen, seen.getValue().size() >= 2);
        }
    }
}
