package com.z2846852.better;

import java.util.ArrayList;

/**
 * Deterministic enemy tactics for the rebuilt campaign. All distances are in arena
 * units; no rendering, timing source, persistent state or new hit points live here.
 */
final class VirusRoleCombat {
    static final int LESSON_NONE = 0, LESSON_PURSUIT = 1, LESSON_FLANK = 2, LESSON_BAIT = 3;
    static final int GUARD_NONE = 0, GUARD_REAR = 1, GUARD_CASTER = 2, GUARD_BLAST_SHELL = 3;
    static final float PURSUIT_RANGE = 165f, FLANK_RANGE = 230f, FLANK_SIDE = 62f, BAIT_RANGE = 150f;
    static final float FUSE_SECONDS = .85f, BAIT_FUSE_SECONDS = .95f;
    private static final float REAR_TIMEOUT = 11.2f, CASTER_TIMEOUT = 12f, SHELL_TIMEOUT = 9.6f;
    private static final float FLANK_OPEN_SECONDS = 3.2f, BAIT_FALLBACK = 8.5f;
    static final float BLAST_RADIUS = 68f;
    static final float FRIENDLY_FUSE_SECONDS = .20f;
    static final float FRIENDLY_RADIUS = 92f;
    static final int LINK_COLOR = 0xFF83ECFF;
    static final int HEAL_COLOR = 0xFF70F1AB;
    static final int FUSE_COLOR = 0xFFFF754F;
    static final int DISARM_COLOR = 0xFFFFDF87;
    private static final int MAX_LINKS = 2;
    private static final int HEAL_TARGETS = 2;
    private static final float LINK_RANGE = 140f, HEAL_RANGE = 136f;
    private static final float SHIELD_STARTUP = .14f, SHIELD_ACTIVE = 2.0f, SHIELD_CYCLE = 3.1f;
    private static final float HEAL_COOLDOWN = 2.35f;

    static final class Tactics {
        VirusModel.Virus linkedBy, healTargetA, healTargetB;
        float entered, jam, healed, healPulse, blocked;
        int lesson;
        float armorOpen, breachFlash, patrolAnchor;
        boolean pursuitBreach, shellBroken, baitAimed, initialized;
        float healCooldown = .34f;
        int healCharges = 4;
        boolean spent;
        float charge, blastX, blastY;
    }

    private static final class Pop {
        final float x, y;
        final int budget;
        final boolean directional;
        final VirusModel.Virus skip;
        float delay;
        Pop(VirusModel.Virus source, float x, float y, float delay, boolean directional) {
            this.x = x;
            this.y = y;
            this.delay = delay;
            this.directional = directional;
            budget = source.maxHp;
            skip = source;
        }
    }

    private final ArrayList<Pop> pops = new ArrayList<>();
    int pursuitBreaches, flankBreaches, baitMarks, shellsBroken;
    long directionalDamage;

    void reset() {
        pops.clear();
        pursuitBreaches = flankBreaches = baitMarks = shellsBroken = 0;
        directionalDamage = 0L;
    }

    boolean hasPendingBlasts() {
        return !pops.isEmpty();
    }

    static void jam(VirusModel.Virus v, float duration) {
        if (duration > 0f) v.tactics.jam = Math.max(v.tactics.jam, duration);
    }

    /** Revalidate at damage time: a source killed earlier in the same tick is gone now. */
    VirusModel.Virus shieldSource(VirusModel.Virus v) {
        VirusModel.Virus source = v.tactics.linkedBy;
        return source != null && canEmitShield(source) && canBeLinked(source, v) ? source : null;
    }

    int guardKind(VirusModel.Virus v) {
        Tactics t = v.tactics;
        // Electronic interference disables a caster's active field, not rear cover
        // or a blast plate. It still stops a healer's pulses in tick().
        if (t.jam > 0f && v.type == VirusModel.SHIELD) return GUARD_NONE;
        if (v.type == VirusModel.HEALER && t.lesson == LESSON_PURSUIT && !t.pursuitBreach
                && t.entered < REAR_TIMEOUT) return GUARD_REAR;
        if (v.type == VirusModel.SHIELD && t.lesson == LESSON_FLANK && t.armorOpen <= 0f
                && t.entered < CASTER_TIMEOUT) return GUARD_CASTER;
        if (v.type == VirusModel.HEAVY && t.lesson == LESSON_BAIT && !t.shellBroken
                && t.entered < SHELL_TIMEOUT) return GUARD_BLAST_SHELL;
        return GUARD_NONE;
    }

    float guardSeconds(VirusModel.Virus v) {
        switch (guardKind(v)) {
            case GUARD_REAR: return REAR_TIMEOUT - v.tactics.entered;
            case GUARD_CASTER: return CASTER_TIMEOUT - v.tactics.entered;
            case GUARD_BLAST_SHELL: return SHELL_TIMEOUT - v.tactics.entered;
            default: return 0f;
        }
    }

    boolean baitReady(VirusModel.Virus v) {
        Tactics t = v.tactics;
        return v.type == VirusModel.EXPLOSIVE && t.lesson == LESSON_BAIT && visible(v)
                && t.jam <= 0f && !t.spent && t.charge <= 0f;
    }

    boolean blocksHit(VirusModel game, VirusModel.Virus v) {
        int guard = guardKind(v);
        if (shieldSource(v) == null && guard == GUARD_NONE) return false;
        if (v.tactics.blocked <= 0f) {
            v.tactics.blocked = .17f;
            int color = guard == GUARD_REAR ? HEAL_COLOR : guard == GUARD_BLAST_SHELL ? FUSE_COLOR : LINK_COLOR;
            game.effect(VirusModel.FX_RING, v.x, v.y, v.r * 3.4f, .26f, color);
        }
        return true;
    }

    /** Brief tactical shelters create front and rear lines without changing world coordinates. */
    float movementScale(VirusModel.Virus v) {
        Tactics t = v.tactics;
        if (v.type == VirusModel.HEALER && t.lesson == LESSON_PURSUIT && t.entered < REAR_TIMEOUT
                && v.y >= 128f && !t.pursuitBreach) return .10f;
        if (v.type == VirusModel.SHIELD && t.lesson == LESSON_FLANK && t.entered < CASTER_TIMEOUT
                && v.y >= 148f && t.armorOpen <= 0f) return .10f;
        if (t.lesson == LESSON_BAIT && t.entered < SHELL_TIMEOUT) {
            if (v.type == VirusModel.EXPLOSIVE && !t.spent && v.y >= 161f) return .09f;
            if (v.type == VirusModel.HEAVY && !t.shellBroken && v.y >= 209f) return .10f;
        }
        if (t.lesson == LESSON_PURSUIT && v.type == VirusModel.HEAVY && v.y >= 219f
                && t.entered < REAR_TIMEOUT) return .16f;
        return 1f;
    }

    private void updateArmor(VirusModel game, VirusModel.Virus v, float dt) {
        Tactics t = v.tactics;
        t.armorOpen = Math.max(0f, t.armorOpen - dt);
        t.breachFlash = Math.max(0f, t.breachFlash - dt);
        if (!visible(v)) return;
        if (!t.initialized) {
            t.initialized = true;
            if (t.lesson == LESSON_PURSUIT && v.type == VirusModel.HEALER) {
                t.healCharges = 6;
                t.patrolAnchor = VirusModel.clamp(v.x, 51f, VirusModel.W - 51f);
            }
        }
        if (t.lesson == LESSON_PURSUIT && v.type == VirusModel.HEALER && t.entered < REAR_TIMEOUT) {
            // Make the support line visibly change lanes even while it stays behind
            // the front armor. The patrol has readable bounds and room to intercept.
            float direction = t.patrolAnchor < VirusModel.W / 2f ? -1f : 1f;
            float wantedX = t.patrolAnchor + direction * 38f * (float) Math.sin(t.entered * 1.87f);
            v.vx = VirusModel.clamp((wantedX - v.x) * 7f, -82f, 82f);
        }
        float dx = game.shipX - v.x, dy = game.shipY - v.y, dd = dx * dx + dy * dy;
        if (guardKind(v) == GUARD_REAR && dd <= PURSUIT_RANGE * PURSUIT_RANGE) {
            t.pursuitBreach = true;
            jam(v, .80f);
            t.breachFlash = .8f;
            pursuitBreaches++;
            game.effect(VirusModel.FX_RING, v.x, v.y, v.r * 4.7f, .42f, HEAL_COLOR);
        }
        if (t.lesson == LESSON_FLANK && v.type == VirusModel.SHIELD && t.jam <= 0f
                && t.entered < CASTER_TIMEOUT && Math.abs(dx) >= FLANK_SIDE && dd <= FLANK_RANGE * FLANK_RANGE) {
            if (t.armorOpen <= 0f) {
                t.breachFlash = .8f;
                flankBreaches++;
                game.effect(VirusModel.FX_RING, v.x, v.y, v.r * 4.7f, .42f, LINK_COLOR);
            }
            t.armorOpen = FLANK_OPEN_SECONDS;
        }
    }

    void tick(VirusModel game, float dt) {
        // Link rebuilding is deterministic and fills at most two slots per emitter.
        // Shield sources can never be linked to each other, so a reachable target
        // for the player always remains. Visible-only links cannot come from off camera.
        for (VirusModel.Virus v : game.viruses) {
            Tactics t = v.tactics;
            if (visible(v)) t.entered += dt;
            t.linkedBy = null;
            t.jam = Math.max(0f, t.jam - dt);
            t.healed = Math.max(0f, t.healed - dt);
            t.healPulse = Math.max(0f, t.healPulse - dt);
            if (t.healPulse <= 0f) t.healTargetA = t.healTargetB = null;
            t.blocked = Math.max(0f, t.blocked - dt);
            updateArmor(game, v, dt);
        }
        for (VirusModel.Virus source : game.viruses) {
            if (!canEmitShield(source)) continue;
            for (int link = 0; link < MAX_LINKS; link++) {
                VirusModel.Virus best = null;
                float bestRank = Float.POSITIVE_INFINITY;
                for (VirusModel.Virus target : game.viruses) {
                    if (target.tactics.linkedBy != null || !canBeLinked(source, target)) continue;
                    float rank = distanceSq(source.x, source.y, target.x, target.y);
                    if (source.escortGroup != 0 && source.escortGroup == target.escortGroup) rank -= 4_000f;
                    if (rank < bestRank) {
                        best = target;
                        bestRank = rank;
                    }
                }
                if (best == null) break;
                best.tactics.linkedBy = source;
            }
        }

        for (VirusModel.Virus v : game.viruses) {
            if (!visible(v) || v.tactics.jam > 0f) continue;
            if (v.type == VirusModel.HEALER) heal(game, v, dt);
            if (v.type == VirusModel.EXPLOSIVE) armOrDetonate(game, v, dt);
            if (game.state != VirusModel.RUNNING) return;
        }
    }

    private static boolean visible(VirusModel.Virus v) {
        return v.hp > 0 && v.y + .45f * v.r >= 50f && v.y <= VirusModel.H - 4f;
    }

    private static boolean canEmitShield(VirusModel.Virus v) {
        if (!visible(v) || v.type != VirusModel.SHIELD || v.tactics.jam > 0f || v.tactics.armorOpen > 0f)
            return false;
        if (v.tactics.lesson == LESSON_FLANK && v.tactics.entered >= CASTER_TIMEOUT) return false;
        float activeAge = v.tactics.entered - SHIELD_STARTUP;
        return activeAge >= 0f && activeAge % SHIELD_CYCLE < SHIELD_ACTIVE;
    }

    private static boolean canBeLinked(VirusModel.Virus source, VirusModel.Virus target) {
        return visible(target) && target != source
                && target.type != VirusModel.SHIELD && target.type != VirusModel.BOSS
                && distanceSq(source.x, source.y, target.x, target.y) <= LINK_RANGE * LINK_RANGE;
    }

    private static void heal(VirusModel game, VirusModel.Virus source, float dt) {
        Tactics t = source.tactics;
        if (t.healCharges == 0) return;
        t.healCooldown -= dt;
        if (t.healCooldown > 0f) return;
        VirusModel.Virus previous = null;
        t.healTargetA = t.healTargetB = null;
        boolean cast = false;
        for (int i = 0; i < HEAL_TARGETS; i++) {
            VirusModel.Virus best = null;
            double missing = 0d;
            for (VirusModel.Virus other : game.viruses) {
                if (other == previous || !visible(other) || other.type == VirusModel.HEALER
                        || other.type == VirusModel.BOSS || other.hp >= other.maxHp
                        || distanceSq(source.x, source.y, other.x, other.y) > HEAL_RANGE * HEAL_RANGE) continue;
                double fraction = (other.maxHp - other.hp) / (double) other.maxHp;
                if (fraction > missing) {
                    missing = fraction;
                    best = other;
                }
            }
            if (best == null) break;
            int dose = t.lesson == LESSON_PURSUIT ? (int) (best.maxHp * 44L / 100L) : best.maxHp / 5;
            int amount = Math.min(best.maxHp - best.hp, Math.max(1, dose));
            best.hp += amount;
            best.tactics.healed = .55f;
            if (i == 0) t.healTargetA = best; else t.healTargetB = best;
            game.effect(VirusModel.FX_RING, best.x, best.y, best.r * 3.6f, .48f, HEAL_COLOR);
            previous = best;
            cast = true;
        }
        // A full-health wave shouldn't spend the healer's charges before the player gets there.
        t.healCooldown = cast ? (t.lesson == LESSON_PURSUIT ? 1.15f : HEAL_COOLDOWN) : .20f;
        if (cast) {
            t.healCharges--;
            t.healPulse = .60f;
            game.effect(VirusModel.FX_RING, source.x, source.y, source.r * 4.2f, .47f, HEAL_COLOR);
        }
    }

    private void armOrDetonate(VirusModel game, VirusModel.Virus source, float dt) {
        Tactics t = source.tactics;
        if (t.spent) return;
        if (t.charge > 0f) {
            t.charge = Math.max(0f, t.charge - dt);
            if (t.charge > 0f) return;
            t.spent = true;
            game.effect(VirusModel.FX_RING, t.blastX, t.blastY, BLAST_RADIUS * 2.5f, .45f, FUSE_COLOR);
            game.explode(t.blastX, t.blastY, FUSE_COLOR, 28);
            if (t.baitAimed) pops.add(new Pop(source, t.blastX, t.blastY, 0f, true));
            if (VirusModel.overlap(t.blastX, t.blastY, BLAST_RADIUS, game.shipX, game.shipY, VirusModel.SHIP_R))
                game.takeHit(VirusModel.DAMAGE_EXPLOSIVE);
            return;
        }

        if (t.lesson == LESSON_BAIT && t.entered < BAIT_FALLBACK) {
            float dx = game.shipX - source.x, dy = game.shipY - source.y;
            float dd = dx * dx + dy * dy;
            if (source.y < 101f || dd > BAIT_RANGE * BAIT_RANGE) return;

            // Every armed point is actually drawn and is fixed. At most 86 arena units
            // from the source: the pilot picks the direction, can lure it across plated
            // enemies, and can leave the danger circle during the generous countdown.
            float scale = Math.min(1f, 86f / Math.max(1f, (float) Math.sqrt(dd)));
            t.blastX = VirusModel.clamp(source.x + dx * scale, 16f, VirusModel.W - 16f);
            t.blastY = VirusModel.clamp(source.y + dy * scale, 75f, VirusModel.H - 25f);
            t.charge = BAIT_FUSE_SECONDS;
            t.baitAimed = true;
            baitMarks++;
            game.warningSerial++;
            game.dodgeWarningSerial++;
            return;
        }
        float approachY = VirusModel.clamp(game.shipY - 410f, 102f, 142f);
        if (source.y < approachY || Math.abs(source.x - game.shipX) > 142f) return;
        // The blast is projected down the source's current lane, never guided onto
        // the player afterward. The circle remains visible for the full .85 seconds,
        // giving time either to leave the marked area or to destroy the attacker.
        t.blastX = VirusModel.clamp(source.x + VirusModel.clamp(game.shipX - source.x, -26f, 26f),
                16f, VirusModel.W - 16f);
        t.blastY = VirusModel.clamp(Math.max(source.y + 58f, game.shipY - 42f), 75f, VirusModel.H - 25f);
        t.charge = FUSE_SECONDS;
        game.warningSerial++;
        game.dodgeWarningSerial++;
    }

    /** Destroying an exploder cancels its hazard and gives a separate friendly chain payoff. */
    void onKilled(VirusModel game, VirusModel.Virus source) {
        if (source.type != VirusModel.EXPLOSIVE || !visibleAtDeath(source)) return;
        Tactics t = source.tactics;
        boolean aimed = t.baitAimed && t.charge > 0f;
        t.charge = 0f;
        float x = aimed ? t.blastX : source.x, y = aimed ? t.blastY : source.y;
        pops.add(new Pop(source, x, y, FRIENDLY_FUSE_SECONDS, aimed));
        float r = aimed ? BLAST_RADIUS : FRIENDLY_RADIUS;
        game.effect(VirusModel.FX_RING, x, y, r * 2f, .38f, DISARM_COLOR);
    }

    void resolveDeaths(VirusModel game, float dt) {
        // Walk the original queue backwards; newly chained pops are left for the
        // next tick and never mutate an iterator or apply an instant recursive sweep.
        for (int i = pops.size() - 1; i >= 0; i--) {
            Pop p = pops.get(i);
            p.delay -= dt;
            if (p.delay > 0f) continue;
            pops.remove(i);
            float radius = p.directional ? BLAST_RADIUS : FRIENDLY_RADIUS;
            game.effect(VirusModel.FX_RING, p.x, p.y, radius * 2.25f, .43f, DISARM_COLOR);
            game.explode(p.x, p.y, DISARM_COLOR, 20);
            for (int j = game.viruses.size() - 1; j >= 0; j--) {
                VirusModel.Virus target = game.viruses.get(j);
                if (target == p.skip || !visible(target)
                        || distanceSq(p.x, p.y, target.x, target.y) > radius * radius) continue;
                // Plate reacts only to a blast the player directed. Shooting the bomb
                // early or waiting still resolves the encounter, but cannot open it early.
                if (p.directional && guardKind(target) == GUARD_BLAST_SHELL) {
                    target.tactics.shellBroken = true;
                    target.tactics.breachFlash = .8f;
                    shellsBroken++;
                }
                // Avoid overflow from the fixed-point model even at the int ceiling.
                int before = target.hp;
                int damage = p.directional
                        ? (int) Math.max(1L, target.maxHp * (target.type == VirusModel.BOSS ? 18L : 72L) / 100L)
                        : (int) Math.min(p.budget, Math.max(1L, (long) target.maxHp * 35L / 100L));
                game.hit(j, damage);
                if (p.directional) directionalDamage += Math.max(0L, (long) before - Math.max(0, target.hp));
            }
        }
    }

    private static boolean visibleAtDeath(VirusModel.Virus v) {
        return v.y + v.r > 44f && v.y < VirusModel.H;
    }

    private static float distanceSq(float x, float y, float xx, float yy) {
        float dx = xx - x;
        float dy = yy - y;
        return dx * dx + dy * dy;
    }
}
