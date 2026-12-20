package com.z2846852.better;

import android.content.Context;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.util.LruCache;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/** Reusable offline textures for real combat events. No I/O in Canvas draw, and the original
 * outlines/warnings/HP stay above the decorative layer. Reduced motion keeps the vector fallback. */
final class VirusReuseFx {
    private static final String DIR = "virus/reuse/fx/";
    static final int COLS = 5, ROWS = 4;
    private static final int FRAME_COUNT = COLS * ROWS, DRAW_LIMIT = 12;
    private static final int CACHE_BYTES = 20 * 1024 * 1024;
    private static final Executor READER = Executors.newSingleThreadExecutor(job -> {
        Thread thread = new Thread(job, "virus-fx-atlas");
        thread.setDaemon(true);
        return thread;
    });

    private final AssetManager assets;
    private final Runnable redraw;
    private final Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Rect crop = new Rect();
    private final RectF patch = new RectF();
    private final Set<Integer> pending = new HashSet<>(), missing = new HashSet<>();
    private final LruCache<Integer, Bitmap> sheets = new LruCache<Integer, Bitmap>(CACHE_BYTES) {
        @Override protected int sizeOf(Integer id, Bitmap sheet) {
            return sheet.getAllocationByteCount();
        }
    };
    private int wantedVariant;
    private boolean closed;

    VirusReuseFx(Context context, Runnable redraw) {
        this.assets = context.getApplicationContext().getAssets();
        this.redraw = redraw;
    }

    static boolean supports(int kind) {
        return kind == VirusModel.FX_BLAST || kind == VirusModel.FX_STAR
                || kind == VirusModel.FX_MUZZLE || kind == VirusModel.FX_GRAVITY
                || kind == VirusModel.FX_FROST || kind == VirusModel.FX_FIRE
                || kind == VirusModel.FX_SHIELD || kind == VirusModel.FX_WING
                || kind == VirusModel.FX_COMBO
                || (kind >= VirusModel.FX_SIDE && kind <= VirusModel.FX_BOSS_RUPTURE);
    }

    static int variant(int level) { return level > 0 ? (level - 1) & 1 : 0; }

    static int frame(float life, float full) {
        if (full <= 0) return 0;
        return Math.max(0, Math.min(FRAME_COUNT - 1, (int) ((1f - life / full) * FRAME_COUNT)));
    }

    static String filename(int kind, int variant) {
        return String.format(Locale.ROOT, "fx-%02d-%d.webp", kind, variant);
    }

    void prepare(int level, int side, int altSide) {
        final int v = variant(level);
        synchronized (this) { wantedVariant = v; }
        // Prefetch the common first-battle events, equipped weapons, and tactile
        // changes. Rare effects enter the same cache only when used.
        request(VirusModel.FX_MUZZLE, v);
        request(VirusModel.FX_BLAST, v);
        request(VirusModel.FX_STAR, v);
        request(VirusModel.FX_SHIELD_BREAK, v);
        request(VirusModel.FX_COMBO, v);
        requestSide(side, v);
        if (altSide != side) requestSide(altSide, v);
        if (level > 0 && level % 5 == 0) request(VirusModel.FX_BOSS_RUPTURE, v);
    }

    private void requestSide(int side, int v) {
        if (side >= VirusModel.SPREAD && side <= VirusModel.BLADE) {
            request(VirusModel.FX_SIDE + side - 1, v);
            if (side == VirusModel.MISSILE) request(VirusModel.FX_MISSILE_POP, v);
            if (side == VirusModel.FISSION) request(VirusModel.FX_FISSION_POP, v);
        }
    }

    private synchronized void request(int kind, int v) {
        int key = kind * 2 + v;
        if (closed || v != wantedVariant || sheets.get(key) != null || missing.contains(key)
                || !pending.add(key)) return;
        READER.execute(() -> read(key, kind, v));
    }

    private void read(int key, int kind, int v) {
        synchronized (this) {
            if (closed || wantedVariant != v) {
                pending.remove(key);
                return;
            }
        }
        Bitmap decoded = null;
        try (InputStream input = assets.open(DIR + filename(kind, v), AssetManager.ACCESS_STREAMING)) {
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = 2;  // 320 -> 160px per cell; 1.95 MiB per live sheet.
            opts.inScaled = false;
            decoded = BitmapFactory.decodeStream(input, null, opts);
        } catch (IOException ignored) {
            // Game effects have no dependency on decoration availability.
        }
        if (decoded != null && (decoded.getWidth() % COLS != 0
                || decoded.getHeight() % ROWS != 0
                || decoded.getWidth() / COLS != decoded.getHeight() / ROWS
                || decoded.getAllocationByteCount() > CACHE_BYTES / 2)) {
            decoded = null;
        }
        synchronized (this) {
            pending.remove(key);
            if (closed || v != wantedVariant) return;
            if (decoded == null) missing.add(key);
            else sheets.put(key, decoded);
        }
        if (decoded != null) redraw.run();
    }

    void drawUnder(Canvas c, VirusModel model, boolean motion) {
        if (!motion) return;
        final int v = variant(model.level);
        synchronized (this) { wantedVariant = v; }
        // Newest-first, with an explicit combined budget and limits for regular
        // hits/fire. This keeps late waves readable and their frame cost bounded.
        int painted = 0, muzzle = 0, hits = 0, kills = 0;
        for (int i = model.fx.size() - 1; i >= 0 && painted < DRAW_LIMIT; --i) {
            VirusModel.Fx f = model.fx.get(i);
            final int kind = f.kind;
            if (!supports(kind) || f.life <= 0 || f.full <= 0 || f.y < 43) continue;
            if (kind == VirusModel.FX_MUZZLE && muzzle++ >= 1) continue;
            if (kind == VirusModel.FX_STAR && hits++ >= 3) continue;
            if (kind == VirusModel.FX_BLAST && kills++ >= 4) continue;
            Bitmap sheet = sheets.get(kind * 2 + v);
            if (sheet == null) {
                request(kind, v);
                continue;
            }
            float w, h, x = f.x, y = f.y, angle = 0;
            int opacity = 192;
            if (kind == VirusModel.FX_SIDE + VirusModel.LASER - 1
                    || kind == VirusModel.FX_SIDE + VirusModel.CHAIN - 1) {
                float dx = f.x2 - x, dy = f.y2 - y;
                float length = (float) Math.hypot(dx, dy);
                if (length < 1) continue;
                x += dx * .5f;
                y += dy * .5f;
                w = kind == VirusModel.FX_SIDE + VirusModel.LASER - 1 ? 62 : 54;
                h = length / .91f;
                angle = 90 + (float) Math.toDegrees(Math.atan2(dy, dx));
                opacity = 180;
            } else {
                w = h = Math.max(32, Math.min(290, f.size * 1.37f));
                if (kind == VirusModel.FX_MUZZLE) { w = 62; h = 70; }
                if (kind == VirusModel.FX_BLAST) angle = f.angle;
                if (kind == VirusModel.FX_STAR) {
                    w = h = Math.min(108, Math.max(58, f.size * 3.8f));
                    opacity = 208;
                }
                if (kind == VirusModel.FX_BOSS_RUPTURE) opacity = 225;
            }
            if (kind == VirusModel.FX_MUZZLE) opacity = 140;
            draw(c, sheet, frame(f.life, f.full), opacity, x,y,w,h,angle);
            painted++;
        }
    }

    private void draw(Canvas c, Bitmap sheet, int frame, int opacity,
                      float x, float y, float w, float h, float angle) {
        int d = sheet.getWidth() / COLS, sx = (frame % COLS) * d, sy = (frame / COLS) * d;
        crop.set(sx, sy, sx + d, sy + d);
        patch.set(x - w * .5f, y - h * .5f, x + w * .5f, y + h * .5f);
        brush.setAlpha(opacity);
        if (angle == 0) c.drawBitmap(sheet, crop, patch, brush);
        else {
            c.save();
            c.rotate(angle, x, y);
            c.drawBitmap(sheet, crop, patch, brush);
            c.restore();
        }
    }

    synchronized void close() {
        closed = true;
        sheets.evictAll();
        pending.clear();
        missing.clear();
    }
}
