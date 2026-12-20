package com.z2846852.better;

import android.content.Context;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;

import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/** Two offline depth planes from the current arena; no frame-thread decode or permanent asset cache. */
final class VirusReuseArenas {
    static final int COUNT = 32;
    private static final String DIR = "virus/reuse/arena/";
    private static final Executor READER = Executors.newSingleThreadExecutor(job -> {
        Thread thread = new Thread(job, "virus-reuse-arena");
        thread.setDaemon(true);
        return thread;
    });

    private final AssetManager assets;
    private final int sample;
    private final Runnable redraw;
    private final RectF rect = new RectF();
    private final Paint ink = new Paint(Paint.FILTER_BITMAP_FLAG);
    private volatile Planes current;
    private int wanted = -1;
    private boolean reading, closed;

    VirusReuseArenas(Context context, Runnable redraw) {
        this.assets = context.getApplicationContext().getAssets();
        // Keep the arena pair below 9 MiB even at normal density, and keep only
        // a single published pair. Smaller devices need just one quarter of that.
        this.sample = context.getResources().getDisplayMetrics().widthPixels >= 720 ? 2 : 4;
        this.redraw = redraw;
    }

    private static final class Planes {
        final int id;
        final Bitmap far;
        final Bitmap rim;
        Planes(int id, Bitmap far, Bitmap rim) {
            this.id = id;
            this.far = far;
            this.rim = rim;
        }
    }

    static int arenaId(int level, int mode) {
        int n = Math.max(1, level) - 1;
        // First eight levels showcase eight distinct art directions. Each successive
        // block varies the district as well; repeat runs are stable for a given mode.
        return Math.floorMod((n % 8) * 4 + (n / 8) + (mode == VirusBalance.NORMAL ? 0 : 2), COUNT);
    }

    static String arenaFile(int id, boolean rim) {
        return "field-" + id + (rim ? "-rim.webp" : "-depth.webp");
    }

    void prepare(int level, int mode) {
        final int id = arenaId(level, mode);
        synchronized (this) {
            if (closed || id == wanted) return;
            wanted = id;
            current = null;
            if (reading) return;
            reading = true;
        }
        READER.execute(this::decodeRequested);
    }

    private Bitmap read(String name) {
        try (InputStream input = assets.open(DIR + name, AssetManager.ACCESS_STREAMING)) {
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inSampleSize = sample;
            options.inScaled = false;
            return BitmapFactory.decodeStream(input, null, options);
        } catch (IOException ignored) {
            return null;
        }
    }

    private void decodeRequested() {
        for (;;) {
            final int id;
            synchronized (this) {
                if (closed) {
                    reading = false;
                    return;
                }
                id = wanted;
            }
            Bitmap far = read(arenaFile(id, false));
            Bitmap rim = far == null ? null : read(arenaFile(id, true));
            synchronized (this) {
                if (closed || id != wanted) {
                    // Neither bitmap has ever been visible to the drawing thread.
                    if (far != null) far.recycle();
                    if (rim != null) rim.recycle();
                    if (closed) {
                        reading = false;
                        return;
                    }
                    continue;
                }
                current = new Planes(id, far, rim);
                reading = false;
            }
            redraw.run();
            return;
        }
    }

    boolean draw(Canvas canvas, int level, int mode, float shipX, float time, boolean motion) {
        Planes pair = current;
        if (pair == null || pair.id != arenaId(level, mode) || pair.far == null) return false;
        final float drift = motion ? Math.max(-1f, Math.min(1f, (180f - shipX) / 180f)) : 0f;
        final float breathe = motion ? (float) Math.sin(time * .61f) : 0f;
        rect.set(-4f + drift * 2f, -4f, VirusModel.W + 4f + drift * 2f, VirusModel.H + 4f);
        canvas.drawBitmap(pair.far, null, rect, ink);
        if (pair.rim != null) {
            rect.set(-8f + drift * 7f, -10f + breathe * 4f,
                VirusModel.W + 8f + drift * 7f, VirusModel.H + 10f + breathe * 4f);
            canvas.drawBitmap(pair.rim, null, rect, ink);
        }
        return true;
    }

    synchronized void close() {
        closed = true;
        current = null;
    }
}
