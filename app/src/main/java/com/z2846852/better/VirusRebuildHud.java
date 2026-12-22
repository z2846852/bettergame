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

    /** Health pulses only connect the exact recipients selected by the simulation. */
    void drawHealLink(Canvas c,float sourceX,float sourceY,float x,float y) {
        float dx=x-sourceX, dy=y-sourceY;
        if(Math.hypot(dx,dy)<20)return;
        stroke(0xa636694e,4.0f);
        c.drawLine(sourceX,sourceY,x,y,paint);
        stroke(HEAL,2);
        for(int i=1;i<=3;i++){
            float s=i*.25f, px=sourceX+dx*s, py=sourceY+dy*s;
            c.drawLine(px-3,py,px+3,py,paint); c.drawLine(px,py-3,px,py+3,paint);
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

    /** One native-height status cell in the battle navigation row. Never paints over enemies. */
    static final class StatusStrip extends android.view.View {
        private final Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Typeface type = Typeface.create("sans-serif", Typeface.BOLD);
        private int level, wave, waves, shields;
        private long power, remaining, total;
        private String title = "", meter = "", defense = "", strength = "";

        StatusStrip(android.content.Context context) {
            super(context);
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
        }

        void update(int level, int wave, int waves, long power, long remaining, long total, int shields) {
            if (this.level == level && this.wave == wave && this.waves == waves && this.power == power
                    && this.remaining == remaining && this.total == total && this.shields == shields) return;
            if (this.level != level || this.wave != wave || this.waves != waves) title = stageLine(level, wave, waves);
            if (this.remaining != remaining || this.total != total || meter.isEmpty()) meter = total > 0
                    ? "敌方 " + healthText(remaining, total) : "敌方无固定总量";
            if (this.shields != shields || defense.isEmpty()) defense = "盾 " + Math.max(0, shields);
            if (this.power != power || strength.isEmpty()) strength = "战力 " + compact(power);
            this.level = level; this.wave = wave; this.waves = waves; this.power = power;
            this.remaining = remaining; this.total = total; this.shields = shields;
            invalidate();
        }

        @Override public void onInitializeAccessibilityNodeInfo(android.view.accessibility.AccessibilityNodeInfo info) {
            super.onInitializeAccessibilityNodeInfo(info);
            if (level > 0) info.setContentDescription(battleDescription(level, wave, waves, power, remaining, total, shields));
        }

        @Override protected void onDraw(Canvas c) {
            super.onDraw(c);
            if (title.isEmpty()) return;
            float density = getResources().getDisplayMetrics().density;
            float font = android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP, 1f,
                    getResources().getDisplayMetrics());
            float x = 7 * density, right = getWidth() - x, w = right - x;
            float middle = getHeight() * .5f;
            // Two fixed columns keep damage ticks and upgrades from moving the controls.
            put(c, title, x, middle - 7*density, 14*font, w*.57f, TEXT, Paint.Align.LEFT);
            put(c, strength, right, middle - 7*density, 12*font, w*.39f, POWER, Paint.Align.RIGHT);
            // Equal fixed time/position: the changing HP digits never shove the wave or shield label sideways.
            put(c, meter, x, middle + 10*density, 11.5f*font, Math.max(1,w-39*density), HEALTH, Paint.Align.LEFT);
            put(c, defense, right, middle + 10*density, 11.5f*font, 35*density, SHIELD, Paint.Align.RIGHT);
            if (total > 0 && w > 0) {
                float y = middle + 15*density, h = 2.5f*density;
                ink.setColor(EMPTY); c.drawRoundRect(x,y,right,y+h,h,h,ink);
                float progress = healthFraction(remaining,total);
                if (progress > 0) {
                    ink.setColor(HEALTH); c.drawRoundRect(x,y,x+w*progress,y+h,h,h,ink);
                }
            }
        }

        private void put(Canvas c, String text, float x, float y, float sp, float width, int color, Paint.Align align) {
            if (width <= 0) return;
            ink.setTypeface(type); ink.setColor(color); ink.setTextAlign(align);
            ink.setTextSize(sp);
            float measured = ink.measureText(text);
            if (measured > width) ink.setTextSize(sp * width / measured);
            c.drawText(text,x,y,ink);
        }
    }

    static String stageLine(int level, int wave, int waves) {
        return "第 " + level + " 关 · " + (waves > 0 ? wave + "/" + waves + " 波" : "无尽");
    }

    static int fitControlSeconds(float seconds) {
        if (!Float.isFinite(seconds)) return 0;
        return (int)Math.max(0,Math.min(999,Math.ceil(seconds)));
    }

    static String controlFootnote(boolean ready, String blocked, float cooldownSeconds) {
        if (ready) return "可用";
        int secs = fitControlSeconds(cooldownSeconds);
        return secs > 0 ? "冷却 " + secs + "s" : blocked;
    }

    private static final int[] ACTION_COLORS = {0xffffb38e, 0xffc7b9ff, 0xff7ee8e3, 0xffffd895};
    /** Present the rule's actual reason; don't infer anything from the artwork or from a gray button. */
    static void presentAction(android.widget.Button button, int slot, String label, String spokenName, int charges,
                              float cooldownSeconds, boolean ready, String blocked, String explanation) {
        String title = charges < 0 ? label : label + " ×" + charges;
        String note = controlFootnote(ready, blocked, cooldownSeconds);
        String spoken = spokenName + (charges < 0 ? "" : "，剩余 " + charges + " 次")
                + "，" + (ready ? "可用" : (explanation.isEmpty() ? note : explanation))
                + (!ready && cooldownSeconds > 0 ? "，" + note : "");
        String key = title + '\n' + note + '\n' + spoken + '\n' + ready;
        if (key.equals(button.getTag())) return;
        button.setTag(key);
        int color = ACTION_COLORS[Math.max(0, Math.min(ACTION_COLORS.length-1,slot))];
        float density = button.getResources().getDisplayMetrics().density;
        android.text.SpannableString lines = new android.text.SpannableString(title + "\n" + note);
        int priority = android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE;
        lines.setSpan(new android.text.style.StyleSpan(Typeface.BOLD),0,title.length(),priority);
        lines.setSpan(new android.text.style.ForegroundColorSpan(ready ? color : 0xffdee8f5),0,title.length(),priority);
        if (!note.isEmpty()) {
            int from = title.length()+1;
            lines.setSpan(new android.text.style.RelativeSizeSpan(.79f),from,lines.length(),priority);
            lines.setSpan(new android.text.style.ForegroundColorSpan(ready ? 0xffb5c5d8 : 0xffb8c5d7),from,lines.length(),priority);
        }
        button.setTextSize(android.util.TypedValue.COMPLEX_UNIT_SP,14);
        button.setIncludeFontPadding(false);
        button.setAllCaps(false);
        button.setGravity(android.view.Gravity.CENTER);
        button.setMaxLines(2);
        button.setLineSpacing(density,1);
        button.setCompoundDrawablesRelative(null,null,null,null);
        int pad = Math.round(3*density);
        button.setPadding(pad,pad,pad,pad);
        button.setText(lines);
        button.setContentDescription(spoken);
        button.setEnabled(ready);
        android.graphics.drawable.GradientDrawable surface = new android.graphics.drawable.GradientDrawable();
        surface.setCornerRadius(12*density);
        surface.setColor(ready ? (0xff171f32 | ((color & 0x00606060) >> 3)) : 0xff121925);
        surface.setStroke(Math.max(1,Math.round(density)),ready ? (0xa0000000 | (color&0xffffff)) : 0xff344258);
        button.setBackground(new android.graphics.drawable.RippleDrawable(
                android.content.res.ColorStateList.valueOf(0x35000000 | (color & 0xffffff)),surface,null));
        button.setPadding(pad,pad,pad,pad);
    }

    /** Brief world cue only during an actual encounter event, not a pre-reserved empty row. */
    void drawEncounterHint(Canvas c, String title, int ink, float base) {
        if (title == null || title.isEmpty()) return;
        paint.setTypeface(strong); paint.setTextSize(15);
        float width = Math.max(80,Math.min(328,paint.measureText(title)+24));
        fill(0xe01a2435); c.drawRoundRect(180-width/2,base-17,180+width/2,base+8,8,8,paint);
        stroke(alpha(ink,155),1.15f);
        c.drawRoundRect(180-width/2,base-17,180+width/2,base+8,8,8,paint);
        label(c,title,180,base+1,15,width-17,ink,Paint.Align.CENTER,true);
    }

    /** A single label on the actor chosen by the actual state, with a pointer to its centerline. */
    void drawPriorityTarget(Canvas c, float x, float y, float r, String callout, int ink) {
        float reach = r+7, left = x-reach, right = x+reach, top = y-reach, bottom = y+reach;
        float arm = 8;
        stroke(0xef101a2d,5.1f);
        brackets(c,left,top,right,bottom,arm);
        stroke(ink,2.4f);
        brackets(c,left,top,right,bottom,arm);
        float tightX = Math.max(45,Math.min(315,x));
        float labelY = y-reach >= 33 ? y-reach-13 : y+reach+15;
        if (labelY > 583) labelY = y-reach-13;
        stroke(ink,1.9f);
        float nearestY = labelY < y ? top : bottom;
        c.drawLine(tightX,labelY+(labelY<y?8:-10),x,nearestY,paint);
        fill(0xee101c2f); c.drawRoundRect(tightX-39,labelY-10,tightX+39,labelY+8,6,6,paint);
        stroke(ink,1.3f); c.drawRoundRect(tightX-39,labelY-10,tightX+39,labelY+8,6,6,paint);
        label(c,callout,tightX,labelY+4,13,70,0xfff0f8ff,Paint.Align.CENTER,true);
    }

    /** A geometric flank invitation, not a path or targeting command. */
    void drawFlankSlot(Canvas c, float x, float y, float side, float depth, int ink) {
        float toward=side>x?1:-1;
        float start=x+toward*36, length=Math.abs(side-start);
        stroke(alpha(ink,170),2.1f);
        for(float offset=0;offset<length;offset+=11) {
            float end=Math.min(length,offset+5);
            c.drawLine(start+offset*toward,y+9,start+end*toward,y+9,paint);
        }
        c.drawLine(side,y+10,side,depth-18,paint);
        c.drawLine(side,depth-8,side-4,depth-16,paint);
        c.drawLine(side,depth-8,side+4,depth-16,paint);
        fill(alpha(ink,36));
        c.drawRoundRect(side-10,depth-5,side+10,depth+6,3,3,paint);
        stroke(ink,2f);
        c.drawLine(side-10,depth,side-10,depth+6,paint);
        c.drawLine(side-10,depth+6,side-3,depth+6,paint);
        c.drawLine(side+10,depth,side+10,depth+6,paint);
        c.drawLine(side+10,depth+6,side+3,depth+6,paint);
    }

    private void brackets(Canvas c, float l, float t, float r, float b, float a) {
        shape.rewind();
        shape.moveTo(l,t+a); shape.lineTo(l,t); shape.lineTo(l+a,t);
        shape.moveTo(r-a,t); shape.lineTo(r,t); shape.lineTo(r,t+a);
        shape.moveTo(r,b-a); shape.lineTo(r,b); shape.lineTo(r-a,b);
        shape.moveTo(l+a,b); shape.lineTo(l,b); shape.lineTo(l,b-a);
        c.drawPath(shape,paint);
    }

    /** Ordinary enemies still communicate damage but their digits no longer replace the character. */
    void drawEnemyLife(Canvas c,float x,float y,float radius,int hp,int maxHp) {
        if (y < 6 || y > 590 || maxHp <= 0) return;
        float half=Math.max(6,Math.min(radius*.56f,17));
        float l=x-half, r=x+half, top=y+radius*.67f, bot=top+3;
        float fraction=healthFraction(hp,maxHp);
        if (fraction>=1) return; // quiet until a hit conveys information
        fill(0xe0162134); c.drawRoundRect(l-1,top-1,r+1,bot+1,3,3,paint);
        if (fraction>0) {
            fill(0xffc0d0e6); c.drawRoundRect(l,top,l+(r-l)*fraction,bot,2,2,paint);
        }
    }

}
