package com.z2846852.better;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.SurfaceTexture;
import android.media.MediaPlayer;
import android.view.Gravity;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.IOException;
import java.io.InputStream;

/** Optional offline, silent tactical illustrations. Never starts a run or autoplays. */
final class VirusArchiveBriefings {
    private static final String DIR = "virus/archive/";
    private static final String[] SECTORS = {"天幕中继", "日冕锻造厂", "棱镜裂隙", "深海绿幕", "暮光引擎"};
    private static final String[] SECTOR_NOTES = {
        "沿外环向前推进。先学会横移和看预警，再过中继门。",
        "锻造场的敌群更密。优先找空隙，战区动画不是实战危险提示。",
        "留心不同方向过来的队形。先闪开威胁，再回头集火。",
        "留出足够的横移空间，小群敌人可以分批清理。",
        "把护盾和主动技能留给最难读的交叉威胁；空档再靠近。",
    };

    private static Session active;
    private static AlertDialog chooser;
    private static Activity chooserOwner;

    private VirusArchiveBriefings() {}

    static void show(Activity owner) {
        if (owner.isFinishing()) return;
        close(owner);
        if (active != null) active.dialog.dismiss();
        if (chooser != null) chooser.dismiss();
        String[] names = new String[SECTORS.length + VirusBoss.NAMES.length];
        for (int i = 0; i < SECTORS.length; i++) names[i] = "战区 0" + (i + 1) + " · " + SECTORS[i];
        for (int i = 0; i < VirusBoss.NAMES.length; i++) names[SECTORS.length + i] = "首领 · " + VirusBoss.NAMES[i];
        chooserOwner = owner;
        AlertDialog selecting = new AlertDialog.Builder(owner)
                .setTitle("离线战术影像")
                .setItems(names, (dialog, id) -> {
                    if (owner.isFinishing()) return;
                    boolean boss = id >= SECTORS.length;
                    int index = boss ? id - SECTORS.length : id;
                    Session session = new Session(owner, boss, index);
                    active = session;
                    session.dialog.show();
                })
                .setNegativeButton("返回", null)
                .create();
        chooser = selecting;
        selecting.setOnDismissListener(ignored -> {
            if (chooser == selecting) {
                chooser = null;
                chooserOwner = null;
            }
        });
        selecting.show();
    }

    /** Wire from Activity.onPause; the window/surface also protects app teardown. */
    static void close(Activity owner) {
        if (chooserOwner == owner && chooser != null) chooser.dismiss();
        if (active != null && active.owner == owner) active.dialog.dismiss();
    }

    private static final class Session implements TextureView.SurfaceTextureListener {
        final Activity owner;
        final AlertDialog dialog;
        final FrameLayout frame;
        final TextureView video;
        final ImageView poster;
        final Button play;
        final TextView message;
        final String filename;
        MediaPlayer player;
        Surface playbackSurface;
        boolean queued, ready, closed, completed;

        Session(Activity activity, boolean boss, int id) {
            owner = activity;
            filename = DIR + "briefings/" + (boss ? "boss-" : "sector-") + id + ".mp4";
            float density = owner.getResources().getDisplayMetrics().density;
            int width = owner.getResources().getDisplayMetrics().widthPixels;
            int height = owner.getResources().getDisplayMetrics().heightPixels;
            int panelHeight = Math.min(Math.round(490 * density), Math.round(height * .47f));
            panelHeight = Math.min(panelHeight, Math.round(width * 1.24f));
            int panelWidth = panelHeight * 3 / 5; // Exact encoded 3:5 display aspect.
            int pad = Math.round(14 * density);

            LinearLayout content = new LinearLayout(owner);
            content.setOrientation(LinearLayout.VERTICAL);
            content.setPadding(pad, pad / 2, pad, pad);
            content.setGravity(Gravity.CENTER_HORIZONTAL);
            frame = new FrameLayout(owner);
            frame.setBackgroundColor(Color.rgb(8, 15, 32));
            video = new TextureView(owner);
            video.setSurfaceTextureListener(this);
            frame.addView(video, new FrameLayout.LayoutParams(-1, -1));
            poster = new ImageView(owner);
            poster.setScaleType(ImageView.ScaleType.CENTER_CROP);
            Bitmap cover = cover(owner, boss ? id % SECTORS.length : id);
            if (cover != null) poster.setImageBitmap(cover);
            poster.setContentDescription(boss ? "首领战术预览封面" : "战区预览封面");
            frame.addView(poster, new FrameLayout.LayoutParams(-1, -1));
            content.addView(frame, new LinearLayout.LayoutParams(panelWidth, panelHeight));

            message = new TextView(owner);
            String tip = boss ? VirusBoss.TIPS[id] : SECTOR_NOTES[id];
            message.setText(tip + "\n离线战术示意 · 无声 · 不代表实战精确时长");
            message.setPadding(0, pad, 0, pad / 2);
            content.addView(message);
            play = new Button(owner);
            play.setText("播放");
            play.setOnClickListener(v -> toggle());
            content.addView(play);
            ScrollView scroll = new ScrollView(owner);
            scroll.addView(content);
            dialog = new AlertDialog.Builder(owner)
                    .setTitle(boss ? "首领 · " + VirusBoss.NAMES[id] : SECTORS[id])
                    .setView(scroll)
                    .setNegativeButton("关闭", null)
                    .create();
            dialog.setOnDismissListener(ignored -> {
                closed = true;
                drop();
                poster.setImageDrawable(null);
                if (active == this) active = null;
            });
        }

        private static Bitmap cover(Activity activity, int zone) {
            try (InputStream input = activity.getAssets().open(DIR + "cover-" + zone + ".webp")) {
                return BitmapFactory.decodeStream(input);
            } catch (IOException ignored) {
                return null;
            }
        }

        void toggle() {
            if (closed) return;
            if (ready && player != null) {
                if (player.isPlaying()) {
                    player.pause();
                    play.setText("继续");
                } else {
                    if (completed) {
                        completed = false;
                        player.seekTo(0);
                    }
                    player.start();
                    play.setText("暂停");
                }
            } else if (video.isAvailable()) {
                prepare();
            } else {
                queued = true;
                play.setText("正在加载…");
                play.setEnabled(false);
            }
        }

        private void prepare() {
            if (closed || player != null || video.getSurfaceTexture() == null) return;
            queued = false;
            final MediaPlayer next;
            try {
                playbackSurface = new Surface(video.getSurfaceTexture());
                next = new MediaPlayer();
                player = next;
            } catch (RuntimeException unavailable) {
                failed();
                return;
            }
            play.setEnabled(false);
            play.setText("正在加载…");
            try (AssetFileDescriptor file = owner.getAssets().openFd(filename)) {
                next.setSurface(playbackSurface);
                next.setDataSource(file.getFileDescriptor(), file.getStartOffset(), file.getLength());
                next.setOnPreparedListener(p -> {
                    if (p != player || closed) return;
                    ready = true;
                    p.start();
                    play.setEnabled(true);
                    play.setText("暂停");
                });
                next.setOnInfoListener((p, what, detail) -> {
                    if (p == player && what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START) poster.setVisibility(View.GONE);
                    return false;
                });
                next.setOnCompletionListener(p -> {
                    if (p != player || closed) return;
                    completed = true;
                    play.setText("再看一次");
                });
                next.setOnErrorListener((p, what, extra) -> {
                    if (p == player && !closed) failed();
                    return true;
                });
                next.prepareAsync();
            } catch (IOException | RuntimeException e) {
                failed();
            }
        }

        private void failed() {
            drop();
            poster.setVisibility(View.VISIBLE);
            play.setEnabled(true);
            play.setText("重试播放");
            if (!message.getText().toString().contains("播放失败")) message.append("\n播放失败，仍可查看上面的玩法说明。");
        }

        private void drop() {
            ready = false;
            completed = false;
            queued = false;
            if (player != null) {
                MediaPlayer dying = player;
                player = null;
                dying.release();
            }
            if (playbackSurface != null) {
                playbackSurface.release();
                playbackSurface = null;
            }
        }

        @Override public void onSurfaceTextureAvailable(SurfaceTexture texture, int width, int height) {
            if (queued) prepare();
        }
        @Override public void onSurfaceTextureSizeChanged(SurfaceTexture texture, int width, int height) {}
        @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture texture) {
            drop();
            if (!closed) {
                poster.setVisibility(View.VISIBLE);
                play.setEnabled(true);
                play.setText("播放");
            }
            return true;
        }
        @Override public void onSurfaceTextureUpdated(SurfaceTexture texture) {}
    }
}
