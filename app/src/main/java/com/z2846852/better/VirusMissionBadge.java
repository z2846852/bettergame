package com.z2846852.better;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.util.LruCache;
import android.view.View;

import java.io.IOException;
import java.io.InputStream;

/** Sector key art isolated from the combat image loader. Native TextViews supply all labels. */
final class VirusMissionBadge extends View {
    private static final int COVER_WIDTH = 512, COVER_HEIGHT = 288;
    private static final LruCache<Integer, Bitmap> COVERS = new LruCache<>(2);
    private final Bitmap cover, ship;
    private final int ink, selected;
    private final Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Path outline = new Path(), mark = new Path();
    private final RectF photo = new RectF(), shuttle = new RectF();
    private final float density;
    private Shader shade;

    static View create(Context context, int stage, int skin) {
        int sector = VirusOrbit.chapter(stage);
        Bitmap art = cover(context, sector);
        return art == null ? null : new VirusMissionBadge(context, stage, sector, skin, art);
    }

    private static synchronized Bitmap cover(Context c, int sector) {
        Bitmap cached = COVERS.get(sector);
        if (cached != null) return cached;
        String path = "virus/archive/cover-" + sector + ".webp";
        try {
            BitmapFactory.Options dimensions = new BitmapFactory.Options();
            dimensions.inJustDecodeBounds = true;
            try (InputStream input = c.getAssets().open(path)) {
                BitmapFactory.decodeStream(input, null, dimensions);
            }
            // Never accidentally decode a full battlefield image in the hangar.
            if (dimensions.outWidth < 1 || dimensions.outWidth > COVER_WIDTH
                    || dimensions.outHeight < 1 || dimensions.outHeight > COVER_HEIGHT) return null;
            try (InputStream input = c.getAssets().open(path)) {
                BitmapFactory.Options options = new BitmapFactory.Options();
                options.inScaled = false;
                options.inPreferredConfig = Bitmap.Config.ARGB_8888;
                Bitmap result = BitmapFactory.decodeStream(input, null, options);
                if (result != null) COVERS.put(sector, result);
                return result;
            }
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    private VirusMissionBadge(Context context, int stage, int sector, int skin, Bitmap cover) {
        super(context);
        this.cover = cover;
        this.ship = VirusArt.shipPreview(context, skin, true);
        this.ink = VirusOrbit.LIGHT[sector];
        this.selected = (Math.max(1, stage) - 1) % 5;
        this.density = getResources().getDisplayMetrics().density;
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    @Override protected void onSizeChanged(int width, int height, int oldWidth, int oldHeight) {
        super.onSizeChanged(width, height, oldWidth, oldHeight);
        if (width <= 0 || height <= 0) return;
        float cut = 12 * density;
        outline.rewind();
        outline.moveTo(cut, 0); outline.lineTo(width, 0);
        outline.lineTo(width, height - cut); outline.lineTo(width - cut, height);
        outline.lineTo(0, height); outline.lineTo(0, cut); outline.close();
        float s = Math.max(width / (float) cover.getWidth(), height / (float) cover.getHeight());
        float w = cover.getWidth() * s, h = cover.getHeight() * s;
        photo.set((width - w) * .54f, (height - h) * .50f,
                (width - w) * .54f + w, (height - h) * .50f + h);
        shade = new LinearGradient(0, 0, width, 0,
                new int[]{0xfc10192d, 0xf410192d, 0x9910192d, 0x1610192d},
                new float[]{0f, .43f, .69f, 1f}, Shader.TileMode.CLAMP);
    }

    @Override protected void onDraw(Canvas c) {
        if (shade == null) return;
        float w = getWidth(), h = getHeight(), d = density;
        c.save(); c.clipPath(outline);
        fill(0xffffffff); c.drawBitmap(cover, null, photo, brush);
        brush.setShader(shade); c.drawRect(0, 0, w, h, brush);
        line(withAlpha(ink, 100), d); c.drawPath(outline, brush);
        line(ink, 2 * d); c.drawLine(13 * d, 1 * d, 61 * d, 1 * d, brush);
        c.drawLine(w - 43 * d, h - d, w - 13 * d, h - d, brush);

        // A sector route strip provides fixed depth, with a lucid marker for the active node.
        float y = h - 10 * d, pad = 13 * d;
        for (int i = 0; i < 5; i++) {
            float x = pad + i * 15 * d;
            fill(withAlpha(ink, i == selected ? 255 : 92));
            mark.rewind(); mark.moveTo(x + 2 * d, y - 2 * d);
            mark.lineTo(x + 11 * d, y - 2 * d); mark.lineTo(x + 9 * d, y + 2 * d);
            mark.lineTo(x, y + 2 * d); mark.close(); c.drawPath(mark, brush);
        }

        if (ship != null && w > 210 * d) {
            float cx = w * .81f, cy = h * .62f, s = Math.min(62 * d, h * .45f);
            c.save(); c.rotate(23, cx, cy);
            line(withAlpha(ink, 79), 4.5f * d);
            c.drawLine(cx, cy + s * .23f, cx, cy + s * .78f, brush);
            line(withAlpha(ink, 223), 1.4f * d);
            c.drawLine(cx, cy + s * .21f, cx, cy + s * .69f, brush);
            shuttle.set(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2);
            fill(0xffffffff); c.drawBitmap(ship, null, shuttle, brush);
            c.restore();
        }
        c.restore();
    }

    private static int withAlpha(int color, int alpha) {
        return (alpha << 24) | (color & 0x00ffffff);
    }
    private void fill(int color) {
        brush.setShader(null); brush.setStyle(Paint.Style.FILL); brush.setColor(color);
    }
    private void line(int color, float stroke) {
        fill(color); brush.setStyle(Paint.Style.STROKE); brush.setStrokeWidth(stroke);
    }
}
