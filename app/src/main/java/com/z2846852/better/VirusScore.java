package com.z2846852.better;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

/** All calls are on the Activity UI thread. Only the current track is streamed, not cached in RAM. */
final class VirusScore {
    private final Context app;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final Runnable restore=()->{ducked=false;mix();};
    private MediaPlayer player;
    private String scene, legacy;
    private boolean primaryUnavailable, legacyUnavailable;
    private boolean prepared, seeking, active, master=true, ducked;
    private int primaryEntryMs, legacyEntryMs;
    private int level=VirusScoreCatalog.DEFAULT_VOLUME;

    VirusScore(Context context){app=context.getApplicationContext();}

    void configure(boolean on,int volume){
        master=on;
        level=Math.max(0,Math.min(100,volume));
        if(!master||level==0){dropPlayer();return;}
        maybePlay();
    }
    void startSector(int chapter,int stage){
        active=true;
        // A retry can recover a transient decoder error instead of caching failure.
        if(primaryUnavailable||legacyUnavailable){scene=null;dropPlayer();}
        select(VirusReuseAudioCatalog.sector(chapter,stage),VirusReuseAudioCatalog.sectorEntryMs(chapter,stage),
                VirusScoreCatalog.ROOT+VirusScoreCatalog.sector(chapter),VirusScoreCatalog.sectorEntryMs(chapter,stage));
    }
    void nextSector(int chapter,int stage){
        select(VirusReuseAudioCatalog.sector(chapter,stage),VirusReuseAudioCatalog.sectorEntryMs(chapter,stage),
                VirusScoreCatalog.ROOT+VirusScoreCatalog.sector(chapter),0);
    }
    void boss(int kind,int stage){
        String original=VirusScoreCatalog.ROOT+VirusScoreCatalog.boss(kind);
        select(VirusReuseAudioCatalog.boss(kind,stage,original),VirusReuseAudioCatalog.bossEntryMs(kind,stage),original,0);
    }
    private void select(String track,int entry,String fallback,int fallbackEntry){
        if(!track.equals(scene)||entry!=primaryEntryMs||!fallback.equals(legacy)||fallbackEntry!=legacyEntryMs){
            scene=track;primaryEntryMs=entry;legacy=fallback;legacyEntryMs=fallbackEntry;
            primaryUnavailable=false;legacyUnavailable=false;dropPlayer();
        }
        maybePlay();
    }
    private void failed(String track){
        if(track.equals(scene))primaryUnavailable=true;
        if(track.equals(legacy))legacyUnavailable=true;
        dropPlayer();
        maybePlay(); // At most one fallback attempt, still gated by pause/mute.
    }
    void suspend(){
        active=false;
        if(player!=null&&prepared){
            try{if(player.isPlaying())player.pause();}catch(IllegalStateException ex){dropPlayer();}
        }
    }
    void resume(){active=true;maybePlay();}
    void leave(){
        scene=null;legacy=null;primaryUnavailable=false;legacyUnavailable=false;active=false;ducked=false;
        ui.removeCallbacks(restore);
        dropPlayer();
    }
    void duck(int ms){
        if(!active||!master||level==0)return;
        ducked=true;mix();
        ui.removeCallbacks(restore);ui.postDelayed(restore,ms);
    }
    private void mix(){
        if(player==null||!prepared)return;
        float gain=VirusScoreCatalog.gain(level,ducked);
        try{player.setVolume(gain,gain);}catch(IllegalStateException ex){dropPlayer();}
    }
    private void maybePlay(){
        if(!active||!master||level==0||scene==null)return;
        if(player!=null){
            if(prepared)startPrepared();
            return;
        }
        // AAPT stores Ogg assets without compression; Android can stream the APK FD directly.
        if(primaryUnavailable&&legacyUnavailable)return;
        String track=primaryUnavailable?legacy:scene;
        int entryMs=primaryUnavailable?legacyEntryMs:primaryEntryMs;
        MediaPlayer candidate=null;
        try(AssetFileDescriptor asset=app.getAssets().openFd(track)){
            candidate=new MediaPlayer();
            player=candidate;
            candidate.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            candidate.setDataSource(asset.getFileDescriptor(),asset.getStartOffset(),asset.getLength());
            candidate.setOnErrorListener((p,what,extra)->{
                if(p==player){
                    Log.w("VirusScore","Local score decoder failed: "+track+" ("+what+", "+extra+")");
                    failed(track);
                }
                return true; // Optional music must never stop combat.
            });
            candidate.setOnSeekCompleteListener(p->{
                if(p!=player)return;
                seeking=false;
                startPrepared();
            });
            candidate.setOnPreparedListener(p->{
                if(p!=player)return;
                prepared=true;
                try{
                    p.setLooping(true);
                    if(entryMs>0&&entryMs<p.getDuration()-1500){
                        seeking=true;
                        p.seekTo(entryMs);
                        return;
                    }
                }catch(IllegalStateException ex){failed(track);return;}
                startPrepared();
            });
            candidate.prepareAsync();
        }catch(Exception ex){
            Log.w("VirusScore","Local score unavailable: "+track,ex);
            if(candidate==player)failed(track);
        }
    }
    private void startPrepared(){
        if(!prepared||seeking||!active||!master||level==0)return;
        mix();
        if(player==null)return;
        try{if(!player.isPlaying())player.start();}catch(IllegalStateException ex){failed(primaryUnavailable?legacy:scene);}
    }
    private void dropPlayer(){
        MediaPlayer current=player;player=null;prepared=false;seeking=false;
        if(current!=null)current.release();
    }
}
