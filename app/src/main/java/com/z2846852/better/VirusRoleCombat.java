package com.z2846852.better;

import java.util.ArrayList;

/**
 * Deterministic enemy tactics for the rebuilt campaign. All distances are in arena
 * units; no rendering, timing source, persistent state or new hit points live here.
 */
final class VirusRoleCombat {
    static final float FUSE_SECONDS = .85f;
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
        VirusModel.Virus linkedBy;
        float entered, jam, healed, healPulse, blocked;
        float healCooldown = .34f;
        int healCharges = 4;
        boolean spent;
        float charge, blastX, blastY;
    }

    private static final class Pop {
        final float x, y;
        final int budget;
        float delay = FRIENDLY_FUSE_SECONDS;
        Pop(VirusModel.Virus source) {
            x = source.x;
            y = source.y;
            budget = source.maxHp;
        }
    }

    private final ArrayList<Pop> pops = new ArrayList<>();

    void reset() {
        pops.clear();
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

    boolean blocksHit(VirusModel game, VirusModel.Virus v) {
        if (shieldSource(v) == null) return false;
        if (v.tactics.blocked <= 0f) {
            v.tactics.blocked = .17f;
            game.effect(VirusModel.FX_RING, v.x, v.y, v.r * 3.4f, .26f, LINK_COLOR);
        }
        return true;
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
            t.blocked = Math.max(0f, t.blocked - dt);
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
        if (!visible(v) || v.type != VirusModel.SHIELD || v.tactics.jam > 0f) return false;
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
            int amount = Math.min(best.maxHp - best.hp, Math.max(1, best.maxHp / 5));
            best.hp += amount;
            best.tactics.healed = .55f;
            game.effect(VirusModel.FX_RING, best.x, best.y, best.r * 3.6f, .48f, HEAL_COLOR);
            previous = best;
            cast = true;
        }
        // A full-health wave shouldn't spend the healer's charges before the player gets there.
        t.healCooldown = cast ? HEAL_COOLDOWN : .20f;
        if (cast) {
            t.healCharges--;
            t.healPulse = .60f;
            game.effect(VirusModel.FX_RING, source.x, source.y, source.r * 4.2f, .47f, HEAL_COLOR);
        }
    }

    private static void armOrDetonate(VirusModel game, VirusModel.Virus source, float dt) {
        Tactics t = source.tactics;
        if (t.spent) return;
        if (t.charge > 0f) {
            t.charge = Math.max(0f, t.charge - dt);
            if (t.charge > 0f) return;
            t.spent = true;
            game.effect(VirusModel.FX_RING, t.blastX, t.blastY, BLAST_RADIUS * 2.5f, .45f, FUSE_COLOR);
            game.explode(t.blastX, t.blastY, FUSE_COLOR, 28);
            if (VirusModel.overlap(t.blastX, t.blastY, BLAST_RADIUS, game.shipX, game.shipY, VirusModel.SHIP_R))
                game.takeHit(VirusModel.DAMAGE_EXPLOSIVE);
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
        source.tactics.charge = 0f;
        pops.add(new Pop(source));
        game.effect(VirusModel.FX_RING, source.x, source.y, FRIENDLY_RADIUS * 1.6f, .38f, DISARM_COLOR);
    }

    void resolveDeaths(VirusModel game, float dt) {
        // Walk the original queue backwards; newly chained pops are left for the
        // next tick and never mutate an iterator or apply an instant recursive sweep.
        for (int i = pops.size() - 1; i >= 0; i--) {
            Pop p = pops.get(i);
            p.delay -= dt;
            if (p.delay > 0f) continue;
            pops.remove(i);
            game.effect(VirusModel.FX_RING, p.x, p.y, FRIENDLY_RADIUS * 2.25f, .43f, DISARM_COLOR);
            game.explode(p.x, p.y, DISARM_COLOR, 20);
            for (int j = game.viruses.size() - 1; j >= 0; j--) {
                VirusModel.Virus target = game.viruses.get(j);
                if (!visible(target) || distanceSq(p.x, p.y, target.x, target.y) > FRIENDLY_RADIUS * FRIENDLY_RADIUS)
                    continue;
                // Avoid overflow from the fixed-point model even at the int ceiling.
                int damage = (int) Math.min(p.budget, Math.max(1L, (long) target.maxHp * 35L / 100L));
                game.hit(j, damage);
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
