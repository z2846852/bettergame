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

/** Offline Archive textures. Decode a single live arena off the drawing thread. */
final class VirusArchiveArt {
    private static final String DIR = "virus/archive/";
    private static final Executor READER = Executors.newSingleThreadExecutor(job -> {
        Thread thread = new Thread(job, "virus-archive-art");
        thread.setDaemon(true);
        return thread;
    });

    private final AssetManager assets;
    private final RectF field = new RectF();
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
    private final Runnable redraw;
    private volatile Arena arena;
    private int wanted = -1;
    private boolean reading, closed;

    VirusArchiveArt(Context context, Runnable redraw) {
        this.assets = context.getApplicationContext().getAssets();
        this.redraw = redraw;
    }

    private static final class Arena {
        final int id;
        final Bitmap image;
        Arena(int id, Bitmap image) {
            this.id = id;
            this.image = image;
        }
    }

    static int arenaId(int level) {
        return (Math.max(1, level) - 1) % 25;
    }

    static String arenaFile(int arenaId) {
        return "sky-" + (arenaId / 5) + "-" + (arenaId % 5) + ".webp";
    }

    static Bitmap sprite(Context context, String filename) {
        return read(context.getAssets(), filename, 2);
    }

    private static Bitmap read(AssetManager assets, String filename, int sampleSize) {
        try (InputStream in = assets.open(DIR + filename, AssetManager.ACCESS_STREAMING)) {
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sampleSize;
            opts.inScaled = false;
            return BitmapFactory.decodeStream(in, null, opts);
        } catch (IOException ignored) {
            return null;
        }
    }

    synchronized void prepare(int level) {
        int id = arenaId(level);
        if (closed || wanted == id) return;
        wanted = id;
        arena = null;
        if (!reading) {
            reading = true;
            READER.execute(this::decodeRequested);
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
            // Source art covers phone and tablet displays. Keep just 1/4 of its pixels
            // in the renderer; no interactive-frame I/O and no all-stage preloading.
            Bitmap bitmap = read(assets, arenaFile(id), 2);
            synchronized (this) {
                if (closed) {
                    reading = false;
                    return;
                }
                if (id != wanted) continue; // Fast navigation coalesces pending requests.
                arena = new Arena(id, bitmap);
                reading = false;
            }
            redraw.run();
            return;
        }
    }

    boolean draw(Canvas canvas, int level, float shipX, boolean motion) {
        Arena current = arena;
        if (current == null || current.id != arenaId(level) || current.image == null) return false;
        float offset = motion ? (180 - shipX) * .022f : 0;
        field.set(-5 + offset, 0, VirusModel.W + 5 + offset, VirusModel.H);
        canvas.drawBitmap(current.image, null, field, paint);
        return true;
    }

    synchronized void close() {
        closed = true;
        arena = null;
    }
}
