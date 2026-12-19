package com.z2846852.better;

/** One optional stage condition, separate from relay pickups and permanent progression. */
final class VirusStageChallenge {
    static final int NONE = 0, CATCH = 1, HOLD = 2, SWITCH = 3;
    static final int PHASE_IDLE = 0, PHASE_TELEGRAPH = 1, PHASE_ACTIVE = 2,
            PHASE_REWARD = 3, PHASE_MISSED = 4, PHASE_DONE = 5;
    static final int EVENT_NONE = 0, EVENT_START = 1, EVENT_CHECKPOINT = 2,
            EVENT_WON = 3, EVENT_MISSED = 4;
    static final int CHOICE_ATTACK = 1, CHOICE_DEFENSE = 2;
    private static final float WIDTH = 360f, BOTTOM = 600f, TOP = 44f, HULL = 11f;
    private static final float TELEGRAPH = 1.40f, RESULT = .90f, CHOICE_HOLD = .48f;
    private static final int BREAK_TARGET = 3;

    int kind, phase, serial, lastEvent, direction, choice, attemptChoice;
    float x1, y1, x2, y2, radius, remaining, duration, progress;
    boolean bossStage, choiceArmed, pendingBossReward;
    // One checkpoint per challenge even when a player repeatedly changes plans.
    boolean completedFirst;
    private int initialKills, initialDamageSerial;
    private float held;

    void reset(int level) {
        bossStage = level >= 5 && level % 5 == 0;
        if (level <= 1) kind = NONE;
        else if (bossStage) kind = SWITCH;
        else if (level < 5) kind = level - 1;
        else {
            int slot = (level - 1) % 5;
            // The boss owns the fifth slot. Rotate combat and scan by sector.
            switch (slot) {
                case 0: kind = level / 5 % 2 == 1 ? CATCH : HOLD; break;
                case 1: kind = level / 5 % 2 == 1 ? HOLD : CATCH; break;
                case 2: kind = SWITCH; break;
                default: kind = level / 5 % 2 == 1 ? HOLD : CATCH; break;
            }
        }
        phase = PHASE_IDLE;
        serial = lastEvent = direction = choice = attemptChoice = 0;
        x1 = x2 = y1 = y2 = radius = remaining = duration = progress = held = 0;
        choiceArmed = completedFirst = pendingBossReward = false;
        initialKills = initialDamageSerial = 0;
    }

    /**
     * Call only while the campaign simulation is running. Damage serial advances on
     * actual ship damage, never on a shield grant. The result cannot end the stage.
     */
    int step(float dt, int wave, boolean bossApproaching, float shipX, float shipY,
            int kills, int damageSerial) {
        if (!(dt > 0f) || kind == NONE || phase == PHASE_DONE) return EVENT_NONE;
        dt = Math.min(dt, .05f);
        if (phase == PHASE_IDLE) {
            if (bossStage ? wave < 3 || !bossApproaching : wave < 2) return EVENT_NONE;
            setup(shipX);
            armChoiceIfNeutral(shipY);
            transition(PHASE_TELEGRAPH, TELEGRAPH);
            return emit(EVENT_START);
        }

        remaining = Math.max(0f, remaining - dt);
        if (phase == PHASE_TELEGRAPH) {
            armChoiceIfNeutral(shipY);
            if (remaining == 0) {
                initialKills = kills;
                initialDamageSerial = damageSerial;
                transition(PHASE_ACTIVE, kind == CATCH ? 1.15f : kind == HOLD ? 4.8f : 3.6f);
            }
            return EVENT_NONE;
        }
        if (phase == PHASE_REWARD || phase == PHASE_MISSED) {
            if (remaining == 0) transition(PHASE_DONE, 0);
            return EVENT_NONE;
        }

        if (kind == CATCH) {
            progress = 1f - remaining / duration;
            if (remaining != 0) return EVENT_NONE;
            return finish(shipX - radius >= x1 && shipX + radius <= x2);
        }

        if (kind == HOLD) {
            int count = Math.max(0, kills - initialKills);
            progress = Math.min(1f, count / (float) BREAK_TARGET);
            // Damage and third break in the same tick is a miss.
            if (initialDamageSerial != damageSerial) return finish(false);
            if (count >= BREAK_TARGET) return finish(true);
            if (remaining == 0) return finish(false);
            return count >= 2 ? checkpoint() : EVENT_NONE;
        }

        armChoiceIfNeutral(shipY);
        int band = !choiceArmed ? 0 : shipY <= y1 ? CHOICE_ATTACK
                : shipY >= y2 ? CHOICE_DEFENSE : 0;
        if (attemptChoice != band) {
            held = 0;
            attemptChoice = band;
        }
        if (band != 0) held += dt;
        progress = Math.min(1f, held / CHOICE_HOLD);
        if (band != 0 && held >= CHOICE_HOLD) {
            choice = band;
            return finish(true);
        }
        if (remaining == 0) return finish(false);
        return band != 0 ? checkpoint() : EVENT_NONE;
    }

    private void setup(float shipX) {
        if (kind == CATCH) {
            direction = shipX < WIDTH / 2f ? 1 : -1;
            x1 = direction < 0 ? 16f : 224f;
            x2 = direction < 0 ? 136f : 344f;
            y1 = TOP;
            y2 = BOTTOM;
            radius = HULL;
        } else if (kind == SWITCH) {
            x1 = 0;
            x2 = WIDTH;
            y1 = 340f;
            y2 = 520f;
        }
    }

    private void armChoiceIfNeutral(float y) {
        if (kind == SWITCH && y > y1 && y < y2) choiceArmed = true;
    }

    private void transition(int next, float seconds) {
        phase = next;
        remaining = duration = seconds;
    }

    private int checkpoint() {
        if (completedFirst) return EVENT_NONE;
        completedFirst = true;
        return emit(EVENT_CHECKPOINT);
    }

    private int finish(boolean won) {
        if (won) progress = 1f;
        transition(won ? PHASE_REWARD : PHASE_MISSED, RESULT);
        return emit(won ? EVENT_WON : EVENT_MISSED);
    }

    private int emit(int event) {
        lastEvent = event;
        serial++;
        return event;
    }

    String title() {
        if (kind == CATCH) return "扫描避险";
        if (kind == HOLD) return "无伤压制";
        if (kind == SWITCH) return "战术分岔";
        return "";
    }

    String hint() {
        if (kind == CATCH) return "归零前整架飞进亮区";
        if (kind == HOLD) return "不受伤，击破 3 个病毒";
        if (kind == SWITCH) {
            if (!choiceArmed) return "先飞到中间，再选战术";
            return "上攻或下撤，停半拍确认";
        }
        return "";
    }
}
