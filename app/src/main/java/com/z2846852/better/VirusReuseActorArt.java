package com.z2846852.better;

import android.content.Context;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;

import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/** Locally bundled atlas sprites. Stage loads coalesce and never block the render thread. */
final class VirusReuseActorArt {
    private static final String DIR = "virus/reuse/actors/";
    private static final int COLUMNS = 4;
    private static final int ROWS = 3;
    private static final int LIMIT = COLUMNS * ROWS;
    private static final Executor READER = Executors.newSingleThreadExecutor(job -> {
        Thread t = new Thread(job, "virus-reuse-actors");
        t.setDaemon(true);
        return t;
    });

    private static final class Set {
        final int index;
        final Bitmap normal, active;
        Set(int index, Bitmap normal, Bitmap active) {
            this.index = index; this.normal = normal; this.active = active;
        }
        Bitmap frame(boolean enabled) {
            return enabled && active != null ? active : normal;
        }
    }

    private final AssetManager assets;
    private final Runnable redraw;
    private final int actorSample;
    private final Rect source = new Rect();
    private final RectF target = new RectF();
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private volatile Bitmap[] enemies;
    private volatile Set bosses, ships;
    private volatile boolean closed;
    private int wantedBoss = -1;
    private int wantedShip = -1;
    private boolean reading;

    VirusReuseActorArt(Context context, Runnable redraw) {
        this.assets = context.getApplicationContext().getAssets();
        this.redraw = redraw;
        actorSample = context.getResources().getDisplayMetrics().widthPixels >= 720 ? 2 : 4;
    }

    static String enemyFile(int kind) { return "enemy-" + kind + ".webp"; }
    static String bossFile(int kind, int phase) { return "boss-" + kind + "-" + phase + ".webp"; }
    static String shipFile(int skin, int boost) { return "ship-" + skin + "-" + boost + ".webp"; }

    synchronized void prepare(int level, int shipSkin) {
        if (closed) return;
        wantedShip = VirusArt.skinIndex(shipSkin);
        wantedBoss = VirusBoss.kind(level);
        request();
    }

    private synchronized void prepareBoss(int boss) {
        if (closed || wantedBoss == boss) return;
        wantedBoss = boss;
        request();
    }

    private synchronized void prepareShip(int skin) {
        if (closed || wantedShip == skin) return;
        wantedShip = skin;
        request();
    }

    // Only called while holding this actor store's monitor.
    private void request() {
        if (reading || enemies != null && wantedBoss >= 0 && wantedShip >= 0
                && bosses != null && bosses.index == wantedBoss && ships != null && ships.index == wantedShip) return;
        reading = true;
        READER.execute(this::readRequested);
    }

    private void readRequested() {
        for (;;) {
            final int ship;
            final int boss;
            synchronized (this) {
                if (closed) { reading = false; return; }
                ship = wantedShip;
                boss = wantedBoss;
            }

            Set currentShip = ships;
            if (ship >= 0 && (currentShip == null || currentShip.index != ship)) {
                Set loaded = new Set(ship, load(shipFile(ship, 0)), load(shipFile(ship, 1)));
                synchronized (this) {
                    if (closed) { reading = false; return; }
                    if (ship == wantedShip) ships = loaded;
                }
                redraw.run();
            }

            if (enemies == null) {
                Bitmap[] collection = new Bitmap[VirusModel.SUMMONER + 1];
                for (int kind = 0; kind < collection.length; kind++) {
                    if (closed) break;
                    if (kind != VirusModel.BOSS) collection[kind] = load(enemyFile(kind));
                }
                synchronized (this) {
                    if (closed) { reading = false; return; }
                    enemies = collection;
                }
                redraw.run();
            }

            Set currentBoss = bosses;
            if (boss >= 0 && (currentBoss == null || currentBoss.index != boss)) {
                Set loaded = new Set(boss, load(bossFile(boss, 0)), load(bossFile(boss, 1)));
                synchronized (this) {
                    if (closed) { reading = false; return; }
                    if (boss == wantedBoss) bosses = loaded;
                }
                redraw.run();
            }

            synchronized (this) {
                if (closed || boss == wantedBoss && ship == wantedShip) {
                    reading = false;
                    return;
                }
            }
        }
    }

    private Bitmap load(String file) {
        try (InputStream stream = assets.open(DIR + file, AssetManager.ACCESS_STREAMING)) {
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = file.startsWith("boss-") ? Math.max(1, actorSample / 2) : actorSample;
            opts.inScaled = false;
            Bitmap bitmap = BitmapFactory.decodeStream(stream, null, opts);
            if (bitmap == null || bitmap.getWidth() % COLUMNS != 0
                    || bitmap.getHeight() % ROWS != 0
                    || bitmap.getWidth() / COLUMNS != bitmap.getHeight() / ROWS) return null;
            return bitmap;
        } catch (IOException ignored) {
            return null;
        }
    }

    private static int frame(float clock, float speed, boolean motion) {
        return motion ? Math.floorMod((int) Math.floor(clock * speed), LIMIT) : 0;
    }

    boolean drawEnemy(Canvas canvas, VirusModel.Virus actor, float time, boolean motion) {
        Bitmap image;
        float speed;
        if (actor.type == VirusModel.BOSS) {
            Set current = bosses;
            if (current == null || current.index != actor.bossKind) {
                prepareBoss(actor.bossKind);
                return false;
            }
            image = current.frame(actor.phase > 0);
            speed = actor.phase > 0 ? 13 : 8;
        } else {
            Bitmap[] current = enemies;
            if (current == null || actor.type < 0 || actor.type >= current.length) return false;
            image = current[actor.type];
            speed = actor.type == VirusModel.FAST ? 15 : 10;
        }
        float squash = motion ? actor.flash * 2.2f : 0;
        float size = actor.r * 2.34f;
        return draw(canvas, image, frame(time + actor.x * .015f, speed, motion), actor.x, actor.y,
                size * (1 + squash), size * (1 - squash));
    }

    boolean drawShip(Canvas canvas, float x, float y, int skin, float time, boolean motion, boolean boosted) {
        skin = VirusArt.skinIndex(skin);
        Set current = ships;
        if (current == null || current.index != skin) {
            prepareShip(skin);
            return false;
        }
        return draw(canvas, current.frame(boosted), frame(time, boosted ? 18 : 12, motion), x, y, 55, 55);
    }

    private boolean draw(Canvas canvas, Bitmap bitmap, int frame, float x, float y, float width, float height) {
        if (bitmap == null) return false;
        int tile = bitmap.getWidth() / COLUMNS;
        int left = frame % COLUMNS * tile, top = frame / COLUMNS * tile;
        // A two-source-pixel margin prevents adjacent cell filtering.
        source.set(left + 1, top + 1, left + tile - 1, top + tile - 1);
        target.set(x - width / 2, y - height / 2, x + width / 2, y + height / 2);
        canvas.drawBitmap(bitmap, source, target, paint);
        return true;
    }

    synchronized void close() {
        closed = true;
        enemies = null;
        bosses = ships = null;
    }
}
