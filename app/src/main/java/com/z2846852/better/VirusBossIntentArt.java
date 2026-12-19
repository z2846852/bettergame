package com.z2846852.better;

import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;

/** Original vector warnings. Draw behind players and projectiles, only during an actual cast wind-up. */
final class VirusBossIntentArt {
    private static final int EDGE = 0xffffaa78;
    private static final int INTENT = 0xB0FFAA78, SOFT = 0x30FF7865;
    private static final float FAN_REACH = 125f * (3.2f - .12f);
    private static final float POISON_REACH = 18f + 38f * (2.6f - .3f);
    private static final float CROSS_REACH = 155f * (3f - .15f);
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final DashPathEffect forecast = new DashPathEffect(new float[]{5f, 6f}, 0f);

    private void pen(int color, float width, boolean dashed) {
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(width);
        p.setStrokeCap(dashed ? Paint.Cap.BUTT : Paint.Cap.ROUND);
        p.setColor(color);
        p.setPathEffect(dashed ? forecast : null);
    }

    private void arrow(Canvas c, float x, float y, float ux, float uy, float size) {
        c.drawLine(x, y, x - ux * size - uy * size * .53f,
                y - uy * size + ux * size * .53f, p);
        c.drawLine(x, y, x - ux * size + uy * size * .53f,
                y - uy * size - ux * size * .53f, p);
    }

    private void shotRay(Canvas c, VirusModel.Virus v, double direction, float reach) {
        float ux = (float)Math.cos(direction), uy = (float)Math.sin(direction);
        // Forecast centerline: not an opaque corridor or a promise that enemies cannot intercept it.
        float begin = Math.min(reach, v.r + 3f);
        pen(INTENT, 1.6f, true);
        c.drawLine(v.x + ux * begin, v.y + uy * begin, v.x + ux * reach, v.y + uy * reach, p);
        pen(EDGE, 1.9f, false);
        float at = begin + 24f;
        if (at < reach) arrow(c, v.x + ux * at, v.y + uy * at, ux, uy, 7f);
    }

    void drawBossIntent(Canvas c, VirusModel.Virus v, boolean motion) {
        if (!(v.warning > 0f)) return;
        c.save();
        c.clipRect(0, 44, 360, 600);
        float dx = v.aimX - v.x, dy = v.aimY - v.y;
        double direction = Math.atan2(dy, dx);
        switch (v.bossKind) {
            case 0: { // Aim, not a certified straight path: the charging boss can bounce.
                float len = (float)Math.hypot(dx, dy);
                if (len > v.r + 7f) {
                    float ux = dx / len, uy = dy / len, begin = v.r + 5f;
                    pen(SOFT, 6f, false);
                    c.drawLine(v.x + ux * begin, v.y + uy * begin, v.aimX, v.aimY, p);
                    pen(INTENT, 1.8f, true);
                    c.drawLine(v.x + ux * begin, v.y + uy * begin, v.aimX, v.aimY, p);
                    pen(EDGE, 2.3f, false);
                    arrow(c, v.aimX, v.aimY, ux, uy, 8f);
                    c.drawCircle(v.aimX, v.aimY, 9f, p);
                }
                break;
            }
            case 3:
                // Match VirusModel's (i - 1.5) * .40 radians, not a symmetric cone sprite.
                for (int i = 0; i < 4; i++) shotRay(c, v, direction + (i - 1.5) * .40, FAN_REACH);
                break;
            case 4: {
                pen(INTENT, 1.9f, true);
                c.drawCircle(v.x, v.y, POISON_REACH, p); // Furthest extent, not damage right now.
                float fraction = motion ? 1f - Math.min(1f, v.warning / .94f) : .5f;
                float ripple = 18f + (POISON_REACH - 18f) * fraction;
                pen(SOFT, 1.5f, false);
                c.drawCircle(v.x, v.y, ripple, p);
                pen(EDGE, 2f, false);
                arrow(c, v.x + POISON_REACH, v.y, 1f, 0f, 7f);
                arrow(c, v.x - POISON_REACH, v.y, -1f, 0f, 7f);
                break;
            }
            case 5:
                pen(INTENT, 1.7f, true);
                c.drawCircle(v.x, v.y, 48f, p); // Damage core; pull itself is not limited to this ring.
                pen(EDGE, 2f, false);
                for (int i = 0; i < 4; i++) {
                    float ux = (i == 0 ? 1 : i == 2 ? -1 : 0);
                    float uy = (i == 1 ? 1 : i == 3 ? -1 : 0);
                    arrow(c, v.x + ux * 50f, v.y + uy * 50f, -ux, -uy, 8f);
                }
                break;
            case 6:
                if (v.casts >= 4) shotRay(c, v, direction, 125f * (3f - .1f));
                break;
            case 7:
                // bossTick increments casts before spawning the four hazards.
                for (int i = 0; i < 4; i++)
                    shotRay(c, v, i * Math.PI / 2 + (v.casts + 1) * .45, CROSS_REACH);
                break;
            default:
                break; // Shield/summon/heal: text only; don't invent a hit area.
        }
        p.setPathEffect(null);
        c.restore();
    }
}
