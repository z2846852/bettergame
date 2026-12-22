package com.z2846852.better;

/** Briefing labels are drawn from the scheduled wave, not from a manually curated list. */
final class VirusSortieIntel {
    private VirusSortieIntel() {}
    private static final int[] PRIORITY = {VirusModel.BOSS, VirusModel.SHIELD, VirusModel.HEALER,
            VirusModel.EXPLOSIVE, VirusModel.SUMMONER, VirusModel.HEAVY, VirusModel.SPLIT,
            VirusModel.FAST, VirusModel.BASIC};
    private static final String[] LABELS = {"首领","盾源","医疗体","火芯","召唤体","重壳","分裂体","快敌","普通"};

    static String contacts(VirusStagePlan.Wave wave) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < PRIORITY.length; i++) {
            int count = 0;
            for (VirusStagePlan.Spawn s : wave.spawns) if (s.role == PRIORITY[i]) count++;
            if (count > 0) {
                if (out.length() > 0) out.append("   /   ");
                out.append(LABELS[i]).append(" ×").append(count);
            }
        }
        return out.toString();
    }
}
