package com.z2846852.better;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Authored combat beats for the offline campaign. Small squads make target priority
 * visible: first understand the threat, then solve it under pressure, then breathe.
 * Times are relative to the start of each wave; the consumer starts the next wave
 * only after this wave has deployed and all its enemies have been defeated.
 */
final class VirusStagePlan {
    static final int MAX_STAGE = 150;
    static final int LESSON_NONE = 0, LESSON_PURSUIT = 1, LESSON_FLANK = 2, LESSON_BAIT = 3;
    private static final int BASIC = 0, FAST = 1, HEAVY = 2, HEALER = 4, SHIELD = 5,
            EXPLOSIVE = 6, BOSS = 7;
    private static final int STRIP = 0, WINGS = 1, SWEEP = 2, GAP = 3, CONVOY = 4,
            FORK = 5, CROSS = 6, BLOOM = 7, STACK = 8, PENDULUM = 9, EDGE_FUSE = 10;
    private static final int AIM = 0, WING_RUNNERS = 1, FUSE = 2, PATCH = 3,
            COVER = 4, WALL = 5, CROSSING = 6, SHIELD_MEDIC = 7, CHAIN = 8,
            FRONT_BACK = 9, OVERLAP = 10, BOMB_ESCORT = 11, MEDIC_PINCER = 12,
            HEAVY_COVER = 13, CROSS_CHARGE = 14, LURE = 15, LAST_SIGNAL = 16,
            FUSE_SOLO = 17, CORRIDOR = 18, COVER_RUNNER = 19, PATCH_TUTORIAL = 20;
    private static final String[] AREAS = {
            "前线", "环线", "生化区", "反应堆", "深空"
    };
    private static final float[] BOSS_WEIGHTS = {6.0f, 6.4f, 6.2f, 6.8f, 6.9f, 7.0f, 6.7f, 7.2f};
    private static final int[][] DECKS = {
            {COVER, CHAIN, WING_RUNNERS, PATCH, CROSSING, FRONT_BACK, WALL, FUSE, BOMB_ESCORT, COVER_RUNNER, CORRIDOR, MEDIC_PINCER},
            {CORRIDOR, COVER_RUNNER, CHAIN, CROSSING, MEDIC_PINCER, FUSE, BOMB_ESCORT, OVERLAP, LURE, WALL, PATCH, FRONT_BACK},
            {PATCH, SHIELD_MEDIC, HEAVY_COVER, MEDIC_PINCER, FRONT_BACK, COVER, CORRIDOR, BOMB_ESCORT, LURE, LAST_SIGNAL, CROSSING, FUSE},
            {CHAIN, CROSS_CHARGE, FUSE, BOMB_ESCORT, WALL, OVERLAP, CORRIDOR, HEAVY_COVER, LURE, COVER_RUNNER, SHIELD_MEDIC, MEDIC_PINCER},
            {LAST_SIGNAL, CROSS_CHARGE, HEAVY_COVER, SHIELD_MEDIC, LURE, FRONT_BACK, OVERLAP, MEDIC_PINCER, BOMB_ESCORT, CHAIN, CORRIDOR, COVER_RUNNER}
    };

    final int stage, mode, enemyCount;
    final String name, hint;
    final List<Wave> waves;
    final long totalHp;

    private VirusStagePlan(int stage, int mode, String name, String hint, List<Wave> waves) {
        this.stage = stage;
        this.mode = mode;
        this.name = name;
        this.hint = hint;
        this.waves = Collections.unmodifiableList(new ArrayList<>(waves));
        long hp = 0;
        int count = 0;
        for (Wave wave : this.waves) {
            hp = Math.addExact(hp, wave.totalHp);
            count += wave.spawns.size();
        }
        totalHp = hp;
        enemyCount = count;
    }

    static final class Wave {
        /** One-based index, like the combat HUD. */
        final int index, encounter, gateSlot, gatePattern;
        final String name, hint;
        final List<Spawn> spawns;
        final long totalHp;

        private Wave(int index, String name, String hint, List<Spawn> spawns) {
            this(index, name, hint, LESSON_NONE, spawns);
        }

        private Wave(int index, String name, String hint, int encounter, List<Spawn> spawns) {
            this(index, name, hint, encounter, spawns, -1, 0);
        }

        private Wave(int index, String name, String hint, int encounter, List<Spawn> spawns, int gateSlot, int gatePattern) {
            this.index = index;
            this.gateSlot = gateSlot;
            this.gatePattern = gatePattern;
            this.encounter = encounter;
            this.name = name;
            this.hint = hint;
            this.spawns = Collections.unmodifiableList(new ArrayList<>(spawns));
            long sum = 0;
            for (Spawn s : this.spawns) sum = Math.addExact(sum, s.hp);
            totalHp = sum;
        }
    }

    static final class Spawn {
        /** Role IDs equal VirusModel's role IDs. Time is in ms since the wave began. */
        final int role, atMs, formation, encounter, group;
        /** Lane excludes the walls; drift is signed logical px/s; speedScale is formation-only. */
        final float lane, speedScale, drift;
        /** Exact scheduled max HP; not an estimate, does not include later healing. */
        final long hp;

        private Spawn(int role, int atMs, int formation, float lane, float speedScale, float drift, long hp) {
            this(role, atMs, formation, lane, speedScale, drift, hp, LESSON_NONE, 0);
        }

        private Spawn(int role, int atMs, int formation, float lane, float speedScale, float drift,
                      long hp, int encounter, int group) {
            this.role = role;
            this.encounter = encounter;
            this.group = group;
            this.atMs = atMs;
            this.formation = formation;
            this.lane = lane;
            this.speedScale = speedScale;
            this.drift = drift;
            this.hp = hp;
        }
    }

    private static final class Pack {
        final int pattern;
        final String title, tactic;
        final int[] roles;

        private Pack(int pattern, String title, String tactic, int... roles) {
            this.pattern = pattern;
            this.title = title;
            this.tactic = tactic;
            this.roles = roles;
        }
    }

    private static final Pack[] PACKS = {
            new Pack(STRIP, "试射", "按住横拖，扫过三个目标", BASIC, BASIC, BASIC),
            new Pack(WINGS, "两翼快袭", "先堵住冲在前面的快敌", FAST, BASIC, FAST, BASIC),
            new Pack(BLOOM, "火芯开花", "橙色火芯会爆，趁它靠近敌群时打掉", BASIC, EXPLOSIVE, BASIC),
            new Pack(CONVOY, "医疗车队", "别和回血硬耗，绕侧面先打医疗体", BASIC, HEALER, BASIC, BASIC),
            new Pack(STACK, "护盾连线", "被连线目标完全免伤，瞄准发盾的那只", BASIC, SHIELD, BASIC),
            new Pack(GAP, "重壳封路", "别全场扫重壳，集中打穿一侧", HEAVY, BASIC, HEAVY),
            new Pack(CROSS, "交叉穿插", "两组在中央交汇，先守一边再换线", FAST, BASIC, BASIC, FAST),
            new Pack(FORK, "双支援编队", "解除护盾，接着切掉回血", BASIC, SHIELD, HEAVY, HEALER),
            new Pack(BLOOM, "双火芯", "利用首个火芯爆炸，再换侧避开第二个", EXPLOSIVE, BASIC, EXPLOSIVE, FAST),
            new Pack(PENDULUM, "前锋与后卫", "冲锋敌走前面，别被拖离后方医疗体", FAST, BASIC, HEALER, HEAVY),
            new Pack(WINGS, "合围接力", "敌人从两侧错时切入，别一直守中间", BASIC, FAST, HEAVY, FAST, BASIC),
            new Pack(CONVOY, "火芯护送", "别朝免伤火芯硬打，先断护盾再利用爆炸", BASIC, SHIELD, EXPLOSIVE, BASIC),
            new Pack(FORK, "医疗双线", "先处理靠前的医疗体，再赶去另一侧", BASIC, HEALER, FAST, HEALER, BASIC),
            new Pack(STACK, "壁垒连锁", "重壳不是源头，瞄准发盾者再清重壳", HEAVY, SHIELD, HEAVY, BASIC),
            new Pack(CROSS, "斜切爆破", "快敌和火芯不同步，清最近火芯后找空位", FAST, EXPLOSIVE, BASIC, FAST, EXPLOSIVE),
            new Pack(SWEEP, "诱饵拖线", "别追孤单的快敌，先清队尾支援", FAST, HEAVY, BASIC, HEALER),
            new Pack(STACK, "终端守卫", "护盾、医疗、火芯相邻，先断供再引爆", SHIELD, HEAVY, HEALER, EXPLOSIVE, BASIC),
            new Pack(EDGE_FUSE, "单个火芯", "先认清橙色火芯，见预警就离开爆心", EXPLOSIVE),
            new Pack(GAP, "换边走廊", "优先借空侧走位，别迎着整排重壳", BASIC, HEAVY, FAST, EXPLOSIVE),
            new Pack(PENDULUM, "快敌护航", "先打掉发盾者，别追着免伤快敌跑", FAST, SHIELD, BASIC, FAST),
            new Pack(CONVOY, "医疗体示范", "外侧医疗体会给受伤敌人回血，先切外侧", HEALER, BASIC, BASIC, BASIC)
    };

    /** Tactical HP remains small; this exact multiplier is shared by matching-stage damage. */
    static long hpUnit(int stage) {
        int step = (boundStage(stage) - 1) / 15;
        long unit = 1;
        for (int i = 0; i < step; i++) unit *= 10;
        return unit;
    }

    static int baseLoad(int stage) {
        return 12 + (boundStage(stage) - 1) * 9 / 10;
    }

    static VirusStagePlan plan(int stage, int mode) {
        int s = boundStage(stage);
        int m = mode < 0 || mode > 4 ? 0 : mode;
        List<Wave> waves = new ArrayList<>(4);
        switch (s) {
            case 1:
            case 2:
            case 3:
                addTacticalWave(waves, s, m, s, 0);
                addTacticalWave(waves, s, m, s, 1);
                break;
            case 4:
                addWave(waves, s, m, PATCH_TUTORIAL);
                addWave(waves, s, m, PATCH, FUSE);
                break;
            case 5:
                addWave(waves, s, m, WING_RUNNERS, FUSE);
                addBoss(waves, s, m, -1);
                break;
            case 6:
                addWave(waves, s, m, COVER);
                addWave(waves, s, m, COVER, WING_RUNNERS);
                break;
            case 7:
                addWave(waves, s, m, WALL);
                addWave(waves, s, m, HEAVY_COVER, FUSE);
                break;
            case 8:
                addWave(waves, s, m, PATCH, CROSSING);
                addWave(waves, s, m, SHIELD_MEDIC, COVER_RUNNER);
                break;
            case 9:
                addTacticalWave(waves, s, m, LESSON_PURSUIT, 1);
                addTacticalWave(waves, s, m, LESSON_BAIT, 0);
                addTacticalWave(waves, s, m, LESSON_FLANK, 1);
                break;
            case 10:
                addWave(waves, s, m, CHAIN, COVER);
                addWave(waves, s, m, FRONT_BACK, CORRIDOR);
                addBoss(waves, s, m, COVER);
                break;
            default:
                addCampaign(waves, s, m);
        }
        int chapter = (s - 1) / 30;
        Wave major = waves.get(s % 5 == 0 ? waves.size() - 1 : 0);
        return new VirusStagePlan(s, m, AREAS[chapter] + " · " + major.name, major.hint, waves);
    }

    private static int boundStage(int stage) {
        return Math.max(1, Math.min(MAX_STAGE, stage));
    }

    private static void addCampaign(List<Wave> waves, int stage, int mode) {
        int chapter = (stage - 1) / 30, local = (stage - 1) % 30;
        int sector = local / 5, mission = local % 5;
        int[] deck = DECKS[chapter];
        int entry = deck[(sector + 2 * mission) % deck.length];
        int pressure = deck[(2 * sector + 3 * mission + 4) % deck.length];
        int release = deck[(5 * sector + mission + 7) % deck.length];
        int pinch = deck[(7 * sector + 4 * mission + 9) % deck.length];
        if (pressure == entry) pressure = deck[(2 * sector + 3 * mission + 5) % deck.length];
        if (release == pressure) release = deck[(5 * sector + mission + 8) % deck.length];
        if (stage % 16 == 0)
            addTacticalWave(waves, stage, mode, 1 + (stage / 16 - 1) % 3, mission % 2);
        else addWave(waves, stage, mode, entry, mission % 2 == 0 ? AIM : release);
        addWave(waves, stage, mode, pressure, pinch, entry);
        if (stage % 5 == 0) {
            // Introduce a different escort than the wave's prior lead. Boss is a real final encounter.
            addBoss(waves, stage, mode, mission == 4 && sector % 2 == 0 ? release : pinch);
        } else if (chapter >= 2 && mission == 3) {
            addWave(waves, stage, mode, release, LURE, pressure);
            addWave(waves, stage, mode, pinch, release);
        } else {
            addWave(waves, stage, mode, release, chapter < 2 ? entry : pinch);
        }
    }

    /** Authored practice and application beats use fixed geometry so the target choice matters.
     * Each one has a small squad and a visible fallback. Later sectors embed a single beat.
     */
    private static void addTacticalWave(List<Wave> waves, int stage, int mode, int encounter, int variant) {
        int wave = waves.size() + 1;
        int time = openAt(stage, mode, wave);
        boolean mirror = ((stage + wave) & 1) != 0;
        List<Spawn> spawns = new ArrayList<>(5);
        String title, hint;
        switch (encounter) {
            case LESSON_PURSUIT:
                title = variant == 0 ? "追击 · 医疗体" : "追击 · 换侧救援";
                hint = "别磨前排。拖向外侧并往上追，贴近医疗体才好打。";
                lessonSpawn(spawns, stage, mode, wave, encounter, HEAVY, .50f, time, .97f, 0, 94, mirror);
                lessonSpawn(spawns, stage, mode, wave, encounter, BASIC, .59f, time + 230, .85f, 1, 52, mirror);
                lessonSpawn(spawns, stage, mode, wave, encounter, HEALER, .235f, time + 900, .95f, -4, 33, mirror);
                if (variant > 0) {
                    lessonSpawn(spawns, stage, mode, wave, encounter, FAST, .68f, time + 1570, 1.03f, -13, 30, mirror);
                    lessonSpawn(spawns, stage, mode, wave, encounter, BASIC, .40f, time + 1990, .88f, 5, 39, mirror);
                }
                break;
            case LESSON_FLANK:
                title = variant == 0 ? "断盾 · 侧翼入口" : "断盾 · 双目标";
                hint = "看蓝色连线，贴近发生器并绕侧。干扰器或断链电弧也能断线。";
                lessonSpawn(spawns, stage, mode, wave, encounter, SHIELD, .355f, time, .96f, 0, 44, mirror);
                lessonSpawn(spawns, stage, mode, wave, encounter, HEAVY, .50f, time + 420, .94f, 2, 94, mirror);
                lessonSpawn(spawns, stage, mode, wave, encounter, BASIC, .61f, time + 600, .90f, -1, 52, mirror);
                if (variant > 0) {
                    lessonSpawn(spawns, stage, mode, wave, encounter, HEAVY, .40f, time + 1280, .88f, 2, 67, mirror);
                    lessonSpawn(spawns, stage, mode, wave, encounter, FAST, .75f, time + 1800, .97f, -9, 28, mirror);
                }
                break;
            case LESSON_BAIT:
                title = variant == 0 ? "诱爆 · 清掉重阵" : "诱爆 · 留一条退路";
                hint = "主动靠近橙核引爆，红圈锁定后撤出。爆风也会炸掉周围的敌人。";
                lessonSpawn(spawns, stage, mode, wave, encounter, HEAVY, .44f, time, 1.02f, 0, 88, mirror);
                lessonSpawn(spawns, stage, mode, wave, encounter, EXPLOSIVE, .355f, time + 260, .94f, 3, 70, mirror);
                lessonSpawn(spawns, stage, mode, wave, encounter, HEAVY, .55f, time + 380, 1.05f, -3, 80, mirror);
                lessonSpawn(spawns, stage, mode, wave, encounter, BASIC, .62f, time + 620, .86f, -4, 42, mirror);
                if (variant > 0) {
                    lessonSpawn(spawns, stage, mode, wave, encounter, FAST, .71f, time + 1650, .98f, -8, 24, mirror);
                }
                break;
            default:
                throw new IllegalArgumentException("unknown encounter: " + encounter);
        }
        waves.add(new Wave(wave, title, hint, encounter, spawns));
    }

    private static void lessonSpawn(List<Spawn> spawns, int stage, int mode, int wave, int encounter,
                                    int role, float lane, int at, float lead, float drift, int hp, boolean mirror) {
        double difficulty = mode == 1 ? 1.13 : mode == 2 || mode == 4 ? 1.28 : mode == 3 ? 1.04 : 1;
        double scale = 1 + .014 * Math.max(0, stage - 3);
        long value = Math.multiplyExact(Math.round(hp * difficulty * scale), hpUnit(stage));
        int formation = encounter == LESSON_PURSUIT ? CONVOY : encounter == LESSON_FLANK ? STACK : BLOOM;
        spawns.add(new Spawn(role, at, formation, mirror ? 1 - lane : lane, lead,
                mirror ? -drift : drift, value, encounter, wave));
    }


    private static void addWave(List<Wave> waves, int stage, int mode, int... packs) {
        int index = waves.size() + 1;
        int time = openAt(stage, mode, index);
        List<Spawn> spawns = new ArrayList<>();
        for (int p = 0; p < packs.length; p++) {
            Pack pack = PACKS[packs[p]];
            addPack(spawns, pack, stage, mode, index, p, time);
            time += packBeat(pack, stage, mode, p);
        }
        Pack lead = PACKS[packs[0]];
        // Slot is chosen in the schedule (not by finding an arbitrary live target).
        // Exactly one non-support carrier; no extra spawns, HP, or overlapping gate attacks.
        int gate = gateFor(stage, index);
        if (gate != 0) {
            int slot = -1;
            for (int i = 0; i < spawns.size(); i++) {
                int role = spawns.get(i).role;
                if (role == HEAVY) { slot = i; break; }
                if (slot < 0 && (role == BASIC || role == FAST)) slot = i;
            }
            if (slot >= 0) {
                String title = gate == 1 ? "锁线哨" : gate == 2 ? "双闸" : "三棱闸";
                waves.add(new Wave(index, lead.title + " · " + title, "红带锁住后侧移，或对准带菱标的闸哨连射打断。", LESSON_NONE, spawns, slot, gate));
                return;
            }
        }
        waves.add(new Wave(index, lead.title, lead.tactic, spawns));
    }

    private static int gateFor(int stage, int wave) {
        if (stage == 4 && wave == 2 || stage == 7 && wave == 1) return 1;
        if (stage < 11 || wave != (stage % 3 == 1 ? 1 : 2)) return 0;
        if (stage < 21) return stage % 3 == 0 ? 1 : 2;
        return 1 + (stage + stage / 10) % 3;
    }

    private static void addBoss(List<Wave> waves, int stage, int mode, int escort) {
        int index = waves.size() + 1;
        int time = openAt(stage, mode, index) + 950;
        List<Spawn> spawns = new ArrayList<>();
        spawns.add(new Spawn(BOSS, time, STRIP, .50f, 1f, stage % 10 == 0 ? -27 : 27,
                hp(stage, mode, BOSS, 1d)));
        String tactic = "先看首领预警，短冲出危险区，再回身输出";
        if (escort >= 0) {
            Pack pack = PACKS[escort];
            addPack(spawns, pack, stage, mode, index, 0, time + 2650);
            tactic = "首领带" + pack.title + "；" + pack.tactic;
        }
        waves.add(new Wave(index, "首领战", tactic + "；半血后留心双闸。", spawns));
    }

    private static int openAt(int stage, int mode, int index) {
        int normal = index == 1 ? stage <= 5 ? 2300 : 1550 : stage <= 6 ? 1450 : 1120;
        return mode == 1 ? normal - 150 : mode == 2 || mode == 4 ? normal - 270 : normal;
    }

    private static int packBeat(Pack pack, int stage, int mode, int slot) {
        int base = stage <= 2 ? 3180 : stage <= 10 ? 3030 : stage <= 60 ? 2720 : 2480;
        // The slow formation buys time after a pressure crest, not another speed-up.
        if (pack.pattern == STACK || pack.pattern == CONVOY) base += 420;
        if (slot % 2 == 1) base += 240;
        if (mode == 1) base -= 160;
        if (mode == 2 || mode == 4) base -= 260;
        return base;
    }

    private static void addPack(List<Spawn> spawns, Pack pack, int stage, int mode, int wave, int slot, int start) {
        int n = pack.roles.length;
        boolean mirror = ((stage + wave + slot) & 1) == 0;
        float sign = mirror ? -1f : 1f;
        for (int c = 0; c < n; c++) {
            int role = pack.roles[c];
            float u = n == 1 ? 0 : c / (n - 1f) - .5f;
            float side = c % 2 == 0 ? -1 : 1;
            float lane, drift, speed = 1f;
            int delay;
            switch (pack.pattern) {
                case WINGS:
                    lane = .5f + side * (.38f - .065f * (c / 2));
                    drift = -side * (stage == 2 ? (role == FAST ? 20 : 15) : (role == FAST ? 34 : 24));
                    delay = c * 180;
                    break;
                case SWEEP:
                    lane = .24f + c * .105f;
                    drift = role == FAST ? 54 : 24;
                    delay = c * 235;
                    break;
                case GAP:
                    lane = .15f + c * .125f;
                    drift = 9;
                    delay = c * 160;
                    break;
                case CONVOY:
                    lane = .26f + c * .115f;
                    drift = pack == PACKS[PATCH_TUTORIAL] ? 7 : 18;
                    speed = .88f;
                    delay = c * 215;
                    break;
                case FORK:
                    lane = c % 2 == 0 ? .29f + .12f * (c / 2) : .39f + .12f * (c / 2);
                    drift = -side * 14;
                    speed = .93f;
                    delay = c * 205;
                    break;
                case CROSS:
                    lane = .5f + side * (.31f - (c / 2) * .13f);
                    drift = -side * (c / 2 == 0 ? 52 : 33);
                    delay = c * 245;
                    break;
                case BLOOM:
                    lane = .5f + u * .42f;
                    drift = u * 46;
                    delay = c * 230;
                    break;
                case STACK:
                    // Shield anchors and ward targets must enter within an actual tether width.
                    lane = stage == 6 ? .33f + u * .31f : .5f + u * .31f;
                    drift = stage == 6 ? 4 : 11;
                    speed = .90f;
                    delay = c * 180;
                    break;
                case EDGE_FUSE:
                    lane = .21f;
                    drift = 8f;
                    speed = .90f;
                    delay = 0;
                    break;
                case PENDULUM:
                    lane = .33f + nudge(c);
                    drift = c % 2 == 0 ? 29 : 16;
                    speed = .95f;
                    delay = c * 240;
                    break;
                default:
                    lane = .5f + u * .60f;
                    drift = stage == 1 ? 0 : u * 17;
                    speed = stage <= 2 ? .81f : .94f;
                    delay = c * 220;
            }
            if (role == EXPLOSIVE && pack.roles[0] == EXPLOSIVE && c >= 2)
                delay += 560; // No pair of explosive telegraphs hits the same beat.
            if (role == EXPLOSIVE && pack.pattern == CROSS && c >= 3) delay += 380;
            if (mirror) lane = 1f - lane;
            double demoHp = stage == 3 && role == EXPLOSIVE ? 1.34d
                    : pack == PACKS[PATCH_TUTORIAL] ? role == HEALER ? 1.34d : 1.48d
                    : stage == 6 && pack == PACKS[COVER] ? role == SHIELD ? 1.42d : 1.30d : 1d;
            spawns.add(new Spawn(role, start + delay, pack.pattern, lane, speed, drift * sign, hp(stage, mode, role, demoHp)));
        }
        // An explosive encore can start after a later non-bomber in the same pack.
        spawns.sort((a, b) -> Integer.compare(a.atMs, b.atMs));
    }

    private static float nudge(int i) {
        return i % 2 == 0 ? .085f * (i / 2) : .22f + .085f * (i / 2);
    }

    private static long hp(int stage, int mode, int role, double demoHp) {
        double weight;
        switch (role) {
            case FAST: weight = .66; break;
            case HEAVY: weight = 2.35; break;
            case HEALER: weight = 1.12; break;
            case SHIELD: weight = 1.28; break;
            case EXPLOSIVE: weight = .92; break;
            case BOSS:
                // More casts, not more mobs: retain enough life for a readable second phase
                // when a late player arrives with an upgraded seven-lane cannon.
                weight = BOSS_WEIGHTS[(stage / 5 - 1) % BOSS_WEIGHTS.length] * (1.35d + stage * .020d);
                break;
            default: weight = 1;
        }
        double difficulty = mode == 1 ? 1.13 : mode == 2 || mode == 4 ? 1.28 : 1;
        if (mode == 3) difficulty = 1.04;
        long tacticalHp = Math.max(1L, Math.round(baseLoad(stage) * weight * difficulty * demoHp));
        return Math.multiplyExact(tacticalHp, hpUnit(stage));
    }
}
