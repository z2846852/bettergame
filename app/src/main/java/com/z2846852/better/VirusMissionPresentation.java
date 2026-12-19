package com.z2846852.better;

/** Shared language and timing for the hangar, flight deck and debrief.
 * No game state is written here. Labels from the authored campaign never leak into other modes.
 */
final class VirusMissionPresentation {
    static final int WAVES = 3;
    static final float FORMATION_SECONDS = 1.18f;

    private VirusMissionPresentation() {}

    static boolean hasFormation(int level, int mode, int wave) {
        return mode == VirusBalance.NORMAL && level >= 1 && level <= VirusBalance.MAX_STAGE
                && wave >= 1 && wave <= WAVES;
    }

    static String formationTitle(int wave, String formation) {
        return "第 " + wave + " 波 · " + formation;
    }

    static String entryLine(int seconds, String waveName) {
        return "敌群入场 " + Math.max(1, seconds)
                + (waveName.isEmpty() ? "" : "  /  " + waveName);
    }

    static float remaining(float expiresAt, float time) {
        return Math.max(0, Math.min(1, (expiresAt - time) / FORMATION_SECONDS));
    }

    static boolean canShowFormation(boolean tacticOwnsRail, int wave, float expiresAt, float time) {
        // First wave already has the existing launch card. Other cards yield to a selected tactic.
        return !tacticOwnsRail && wave >= 2 && wave <= WAVES && remaining(expiresAt, time) > 0;
    }
}
