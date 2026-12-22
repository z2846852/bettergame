package com.z2846852.better;

/** Tutorial settings are deliberately separate from campaign and sandbox slots. */
final class VirusGuide {
    static final int NEW = 0, SEEN = 1, SKIPPED = 2, REPLAY_PENDING = 3,
            SKIPPED_NEW = 4, SKIPPED_REPLAY = 5;

    private VirusGuide() {}

    static int status(int value) {
        return value >= NEW && value <= SKIPPED_REPLAY ? value : NEW;
    }

    static boolean shouldBriefBeforeLaunch(int value, boolean sandbox, int unlocked, int clears) {
        int state = status(value);
        return state == REPLAY_PENDING || (state == NEW && !sandbox && unlocked <= 2 && clears <= 1);
    }

    static boolean inlineBrief(int value, boolean sandbox, int unlocked, int clears) {
        return status(value) == NEW && shouldBriefBeforeLaunch(value, sandbox, unlocked, clears);
    }

    static boolean hintsEnabled(int value) {
        return status(value) < SKIPPED_NEW && status(value) != SKIPPED;
    }

    static int setHints(int value, boolean enabled) {
        int state = status(value);
        if (!enabled) {
            if (state == NEW) return SKIPPED_NEW;
            if (state == REPLAY_PENDING) return SKIPPED_REPLAY;
            return hintsEnabled(state) ? SKIPPED : state;
        }
        if (state == SKIPPED_NEW) return NEW;
        if (state == SKIPPED_REPLAY) return REPLAY_PENDING;
        return state == SKIPPED ? SEEN : state;
    }

    static String detailForWeapon(int weapon) {
        switch (weapon) {
            case VirusModel.SPREAD: return "子弹向两边散开，适合扫一排目标。";
            case VirusModel.MISSILE: return "导弹会跟着目标拐弯，适合追漏网的病毒。";
            case VirusModel.LASER: return "直线贯穿，同一列的目标可以一起打。";
            case VirusModel.CHAIN: return "电弧可同时击中挤在一起的几个目标。";
            case VirusModel.GRAVITY: return "把附近病毒往中心拉，适合把一团目标集中起来打。";
            case VirusModel.FROST: return "打中后减慢目标，给躲避多留一点时间。";
            case VirusModel.FISSION: return "一次散射七发，命中还会拖慢目标周围的病毒。";
            case VirusModel.TURRET: return "两侧炮台自动各射两发，不用另外按键。";
            case VirusModel.BLADE: return "飞刀绕着战机打近处的目标，别为了贴近而撞上去。";
            default: return "";
        }
    }
}
