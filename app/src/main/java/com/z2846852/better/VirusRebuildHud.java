package com.z2846852.better;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;

/** Offline campaign instruments and semantic enemy cues; does not own combat state or input. */
final class VirusRebuildHud {
    // Logical canvas is 360 wide. Keep statistics in the 43-unit battle header,
    // and read-only loadout feedback in its own upper rail above existing signal cards.
    static final float TOP_RAIL = 81f;
    static final float LOADOUT_TOP = -77f, LOADOUT_BOTTOM = -48f;
    private static final float METER_LEFT = 112f, METER_RIGHT = 236f;
    private static final long[] MAGNITUDES = {1L, 1000L, 1_000_000L, 1_000_000_000L, 1_000_000_000_000L};
    private static final String[] UNITS = {"", "k", "M", "B", "T"};
    private static final int PANEL = 0xff10182b, EDGE = 0xff304765, TEXT = 0xffeef6ff, MUTED = 0xffb9c9dc;
    private static final int HEALTH = 0xff9cceff, POWER = 0xffffd98a, SHIELD = 0xff81e8ff;
    private static final int HEAL = 0xff88f6c0, BURST = 0xffffa16f, PHASE = 0xffcfbcff;
    private static final int EMPTY = 0xff263a53;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path shape = new Path();
    private final Typeface strong = Typeface.create("sans-serif-condensed", Typeface.BOLD);
    private final Typeface normal = Typeface.create("sans-serif", Typeface.NORMAL);
    private int levelKey = Integer.MIN_VALUE, waveKey = Integer.MIN_VALUE, wavesKey = Integer.MIN_VALUE;
    private int shieldsKey = Integer.MIN_VALUE;
    private long powerKey = Long.MIN_VALUE, remainingKey = Long.MIN_VALUE, totalKey = Long.MIN_VALUE;
    private String levelText = "", waveText = "", shieldText = "", powerText = "", hpText = "";
    private final String[] inventoryValue = {"", "", ""};
    private final int[] inventoryCharges = {Integer.MIN_VALUE, Integer.MIN_VALUE, Integer.MIN_VALUE};
    private String reserveName = null, reserveTitle = "", reserveState = "";
    private int reserveTenths = Integer.MIN_VALUE;
    private boolean lastReserveReady;

    /** No float conversion and no multiplying long values: works across the signed-long range. */
    static String compact(long value) {
        if (value > -1000L && value < 1000L) return Long.toString(value);
        boolean negative = value < 0;
        long magnitude = negative ? value : -value; // Negative arithmetic also covers Long.MIN_VALUE.
        int group = UNITS.length - 1;
        while (magnitude > -MAGNITUDES[group]) group--;
        long place = MAGNITUDES[group], whole = -(magnitude / place);
        long remainder = -(magnitude % place);
        int hundredths = whole < 10L ? (int) (remainder / (place / 100L)) : 0;
        int tenths = whole >= 10L && whole < 100L ? (int) (remainder / (place / 10L)) : 0;
        String decimal = hundredths > 0
                ? (hundredths % 10 == 0 ? "." + hundredths / 10 : "." + (hundredths < 10 ? "0" : "") + hundredths)
                : (tenths > 0 ? "." + tenths : "");
        return (negative ? "-" : "") + whole + decimal + UNITS[group];
    }

    static String healthText(long remainingHp, long totalHp) {
        if (totalHp <= 0) return "不设上限";
        return compact(Math.max(0L, Math.min(remainingHp, totalHp))) + " / " + compact(totalHp);
    }

    static float healthFraction(long remainingHp, long totalHp) {
        if (remainingHp <= 0 || totalHp <= 0) return 0;
        if (remainingHp >= totalHp) return 1;
        return (float) ((double) remainingHp / totalHp);
    }

    static int timerTenths(float seconds) {
        if (!Float.isFinite(seconds) || seconds <= 0) return 0;
        return (int) Math.max(1, Math.min(9999, Math.ceil((double) (seconds * 10f))));
    }

    static String timerText(int tenths) {
        return tenths / 10 + "." + tenths % 10 + "s";
    }

    static float cooldownFraction(float remaining, float max) {
        if (!Float.isFinite(remaining) || !Float.isFinite(max) || max <= 0) return 0;
        return Math.max(0f, Math.min(1f, 1f - remaining / max));
    }

    static String battleDescription(int level, int wave, int waves, long power, long remainingHp, long totalHp, int shields) {
        return "第 " + level + " 关，" + (waves > 0 ? "第 " + wave + " 波，共 " + waves + " 波，" : "")
                + "战力 " + power + "，" + (totalHp > 0
                ? "剩余敌方血量 " + Math.max(0L, Math.min(remainingHp, totalHp)) + "，预计总血量 " + totalHp
                : "不设关卡总血量") + "，护盾 " + Math.max(shields, 0);
    }

    private void fill(int ink) { paint.setColor(ink); paint.setStyle(Paint.Style.FILL); }
    private void stroke(int ink, float width) {
        paint.setColor(ink); paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(width); paint.setStrokeCap(Paint.Cap.ROUND); paint.setStrokeJoin(Paint.Join.ROUND);
    }
    private static int alpha(int ink, int a) { return (ink & 0xffffff) | (a << 24); }
    private void label(Canvas c, String value, float x, float baseline, float size, float width, int ink, Paint.Align anchor, boolean bold) {
        if (value == null || value.isEmpty()) return;
        fill(ink);
        paint.setTypeface(bold ? strong : normal);
        paint.setTextAlign(anchor);
        paint.setTextSize(size);
        float textWidth = paint.measureText(value);
        if (textWidth > width) paint.setTextSize(size * width / textWidth);
        c.drawText(value, x, baseline, paint);
    }

    void drawCombat(Canvas c, int level, int wave, int waves, long power, long remainingHp, long totalHp, int shields) {
        if (levelKey != level) { levelKey = level; levelText = "第 " + level + " 关"; }
        if (waveKey != wave || wavesKey != waves) {
            waveKey = wave; wavesKey = waves;
            waveText = waves > 0 ? "波次 " + wave + "/" + waves : "无尽";
        }
        if (powerKey != power || powerText.isEmpty()) { powerKey = power; powerText = compact(power); }
        if (remainingKey != remainingHp || totalKey != totalHp || hpText.isEmpty()) {
            remainingKey = remainingHp; totalKey = totalHp; hpText = healthText(remainingHp, totalHp);
        }
        if (shieldsKey != shields) { shieldsKey = shields; shieldText = "护盾 " + Math.max(0, shields); }
        fill(PANEL); c.drawRect(0, 0, 360, 43, paint);
        fill(0xff15263d); c.drawRect(97, 1, 251, 42, paint);
        stroke(EDGE, 1); c.drawLine(0, 42, 360, 42, paint);
        c.drawLine(97, 6, 97, 37, paint); c.drawLine(251, 6, 251, 37, paint);
        label(c, levelText, 12, 18, 15.5f, 79, TEXT, Paint.Align.LEFT, true);
        label(c, waveText, 12, 34, 12, 79, MUTED, Paint.Align.LEFT, false);
        label(c, "剩余 / 总血量", 174, 13, 12, 138, HEALTH, Paint.Align.CENTER, true);
        label(c, hpText, 174, 29, 15, 143, TEXT, Paint.Align.CENTER, true);
        fill(EMPTY); c.drawRoundRect(METER_LEFT, 34, METER_RIGHT, 38.5f, 2, 2, paint);
        float fraction = healthFraction(remainingHp, totalHp);
        if (fraction > 0) {
            fill(HEALTH);
            c.drawRoundRect(METER_LEFT, 34, METER_LEFT + (METER_RIGHT - METER_LEFT) * fraction, 38.5f, 2, 2, paint);
        }
        label(c, "战力", 347, 12, 12, 89, POWER, Paint.Align.RIGHT, true);
        label(c, powerText, 347, 26, 15, 89, TEXT, Paint.Align.RIGHT, true);
        label(c, shieldText, 347, 38, 11, 89, shields > 0 ? SHIELD : MUTED, Paint.Align.RIGHT, false);
    }

    void drawLoadout(Canvas c, int repairCharges, int jamCharges, int phaseCharges, String weaponLabel,
                     float weaponCooldownSeconds, float weaponCooldownMax) {
        drawLoadout(c,repairCharges,jamCharges,phaseCharges,weaponLabel,weaponCooldownSeconds,weaponCooldownMax,true);
    }
    void drawLoadout(Canvas c, int repairCharges, int jamCharges, int phaseCharges, String weaponLabel,
                     float weaponCooldownSeconds, float weaponCooldownMax, boolean readyToFire) {
        inventory(0, repairCharges);
        inventory(1, jamCharges);
        inventory(2, phaseCharges);
        if (!java.util.Objects.equals(reserveName, weaponLabel) || reserveTitle.isEmpty()) {
            reserveName = weaponLabel;
            reserveTitle = weaponLabel == null || weaponLabel.isEmpty() ? "副武器" : "副武器 · " + weaponLabel;
        }
        boolean equipped = weaponLabel != null && !weaponLabel.isEmpty();
        int tenths = equipped ? timerTenths(weaponCooldownSeconds) : -1;
        if (reserveTenths != tenths || lastReserveReady != readyToFire) {
            reserveTenths=tenths;lastReserveReady=readyToFire;
            reserveState=tenths>0?"冷却 "+timerText(tenths):tenths==0?(readyToFire?"可用":"待瞄准"):"未装备";
        }
        fill(0xff0d172a); c.drawRoundRect(9, LOADOUT_TOP, 351, LOADOUT_BOTTOM, 5, 5, paint);
        stroke(EDGE, 1); c.drawRoundRect(9, LOADOUT_TOP, 351, LOADOUT_BOTTOM, 5, 5, paint);
        item(c, 0, 12, "修复", HEAL);
        item(c, 1, 80, "干扰", SHIELD);
        item(c, 2, 148, "相位", PHASE);
        stroke(EDGE, 1); c.drawLine(215, -73, 215, -52, paint);
        label(c, reserveTitle, 222, -65, 11.5f, 119, POWER, Paint.Align.LEFT, true);
        label(c, reserveState, 222, -53, 10.5f, 65, tenths == 0 && readyToFire ? HEAL : MUTED, Paint.Align.LEFT, false);
        if (equipped) {
            fill(EMPTY); c.drawRoundRect(294, -58, 342, -53, 2, 2, paint);
            float charged = cooldownFraction(weaponCooldownSeconds, weaponCooldownMax);
            if (charged > 0) {
                fill(tenths == 0 ? POWER : 0xff9eace1);
                c.drawRoundRect(294, -58, 294 + 48 * charged, -53, 2, 2, paint);
            }
        }
    }

    private void inventory(int index, int charges) {
        if (inventoryCharges[index] == charges) return;
        inventoryCharges[index] = charges;
        inventoryValue[index] = charges > 0 ? "×" + charges : "用尽";
    }

    private void item(Canvas c, int index, float left, String name, int ink) {
        boolean ready = inventoryCharges[index] > 0;
        fill(ready ? alpha(ink, 30) : 0xff162337);
        c.drawRoundRect(left + 1, -73, left + 63, -52, 4, 4, paint);
        label(c, name, left + 7, -58, 11.3f, 24, ready ? ink : MUTED, Paint.Align.LEFT, true);
        label(c, inventoryValue[index], left + 57, -58, 11.2f, 25, ready ? TEXT : MUTED, Paint.Align.RIGHT, true);
    }

    /** Render before actors: no opaque strokes across enemies, HP digits, or the tracked ship. */
    void drawShieldLink(Canvas c, float sourceX, float sourceY, float targetX, float targetY, float targetRadius) {
        float dx = targetX - sourceX, dy = targetY - sourceY;
        float length = (float) Math.hypot(dx, dy);
        if (length < targetRadius + 5) return;
        float ux = dx / length, uy = dy / length;
        float end = length - targetRadius - 4;
        stroke(0xc015384d, 4.5f);
        c.drawLine(sourceX, sourceY, sourceX + ux * end, sourceY + uy * end, paint);
        stroke(0xe37be1ff, 1.8f);
        for (float t = 0; t < end; t += 9) {
            float next = Math.min(end, t + 5);
            c.drawLine(sourceX + ux * t, sourceY + uy * t, sourceX + ux * next, sourceY + uy * next, paint);
        }
    }

    /** Role symbols remain present with reduced motion, and use different silhouettes, not just colors. */
    void drawEnemyTactics(Canvas c, float x, float y, float r, boolean healer, boolean emitter, boolean exploder,
                          boolean protectedLinked, float healed, float charge, float blastX, float blastY,
                          float blastRadius, boolean motion) {
        if (exploder && charge > 0 && blastRadius > 0) drawBlastZone(c, blastX, blastY, blastRadius, charge, motion);
        if (protectedLinked) {
            float outer = r + 4.5f;
            stroke(0xe9193146, 5.0f);
            c.drawCircle(x, y, outer, paint);
            stroke(SHIELD, 2.4f);
            for (int i = 0; i < 4; i++)
                c.drawArc(x - outer, y - outer, x + outer, y + outer, i * 90f - 36f, 72f, false, paint);
        }
        if (healed > 0) {
            float outer = r + (protectedLinked ? 10 : 6);
            stroke(HEAL, 2.4f);
            c.drawArc(x - outer, y - outer, x + outer, y + outer, 34, 64, false, paint);
            c.drawArc(x - outer, y - outer, x + outer, y + outer, 214, 64, false, paint);
        }
        if (y < 45 || y > 589) return;
        float left = Math.max(11, Math.min(349, x - r * .72f));
        float right = Math.max(11, Math.min(349, x + r * .72f));
        float markerY = Math.max(53, Math.min(588, y + r * .72f));
        if (healer) {
            chip(c, left, markerY, HEAL);
            stroke(HEAL, 2.6f);
            c.drawLine(left - 4, markerY, left + 4, markerY, paint);
            c.drawLine(left, markerY - 4, left, markerY + 4, paint);
        }
        if (emitter) {
            chip(c, left, markerY, SHIELD);
            shape.rewind(); shape.moveTo(left, markerY - 5);
            shape.lineTo(left + 4.8f, markerY - 3); shape.lineTo(left + 3.8f, markerY + 2.5f);
            shape.lineTo(left, markerY + 5.5f); shape.lineTo(left - 3.8f, markerY + 2.5f);
            shape.lineTo(left - 4.8f, markerY - 3); shape.close();
            stroke(SHIELD, 1.75f); c.drawPath(shape, paint);
        }
        if (exploder) {
            chip(c, right, markerY, BURST);
            hazardGlyph(c, right, markerY, 5.6f);
        }
    }

    private void chip(Canvas c, float x, float y, int ink) {
        fill(0xf5152034); c.drawCircle(x, y, 9, paint);
        stroke(ink, 1.4f); c.drawCircle(x, y, 8, paint);
    }

    void drawBlastZone(Canvas c, float x, float y, float radius, float charge, boolean motion) {
        float intensity = motion ? Math.max(0, Math.min(1, 1f - charge / .85f)) : 1f;
        fill(alpha(BURST, 31 + (int) (29 * intensity)));
        c.drawCircle(x, y, radius, paint);
        stroke(0xf7442130, 5.0f); c.drawCircle(x, y, radius, paint);
        stroke(BURST, 2.35f); c.drawCircle(x, y, radius, paint);
        for (int i = 0; i < 8; i++) {
            float radians = (float) (i * Math.PI / 4);
            float ux = (float) Math.cos(radians), uy = (float) Math.sin(radians);
            c.drawLine(x + (radius - 7) * ux, y + (radius - 7) * uy, x + (radius - 2) * ux, y + (radius - 2) * uy, paint);
        }
        float titleX = Math.max(31, Math.min(329, x));
        float titleY = Math.max(59, Math.min(588, y + radius - 10));
        fill(0xf5331d2d); c.drawRoundRect(titleX - 28, titleY - 10, titleX + 28, titleY + 6, 8, 8, paint);
        label(c, "爆炸 " + timerText(timerTenths(charge)), titleX, titleY + 2, 11, 51, 0xffffd3b8, Paint.Align.CENTER, true);
    }

    private void hazardGlyph(Canvas c, float x, float y, float r) {
        shape.rewind(); shape.moveTo(x, y - r); shape.lineTo(x + r, y + r * .7f);
        shape.lineTo(x - r, y + r * .7f); shape.close();
        stroke(BURST, 1.5f); c.drawPath(shape, paint);
        c.drawLine(x, y - r * .4f, x, y + r * .06f, paint);
        fill(BURST); c.drawCircle(x, y + r * .37f, 1, paint);
    }
}
