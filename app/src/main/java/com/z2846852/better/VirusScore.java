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
    private String scene, unavailable;
    private boolean prepared, seeking, active, master=true, ducked;
    private int entryMs;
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
        unavailable=null;
        select(VirusScoreCatalog.sector(chapter),VirusScoreCatalog.sectorEntryMs(chapter,stage));
    }
    void nextSector(int chapter){select(VirusScoreCatalog.sector(chapter),0);}
    void boss(int kind){select(VirusScoreCatalog.boss(kind),0);}
    private void select(String track,int entry){
        if(!track.equals(scene)||entry!=entryMs){
            scene=track;entryMs=entry;unavailable=null;dropPlayer();
        }
        maybePlay();
    }
    void suspend(){
        active=false;
        if(player!=null&&prepared){
            try{if(player.isPlaying())player.pause();}catch(IllegalStateException ex){dropPlayer();}
        }
    }
    void resume(){active=true;maybePlay();}
    void leave(){
        scene=null;unavailable=null;active=false;ducked=false;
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
        if(!active||!master||level==0||scene==null||scene.equals(unavailable))return;
        if(player!=null){
            if(prepared)startPrepared();
            return;
        }
        // AAPT stores Ogg assets without compression; Android can stream the APK FD directly.
        String track=scene;
        MediaPlayer candidate=null;
        try(AssetFileDescriptor asset=app.getAssets().openFd(VirusScoreCatalog.ROOT+track)){
            candidate=new MediaPlayer();
            player=candidate;
            candidate.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            candidate.setDataSource(asset.getFileDescriptor(),asset.getStartOffset(),asset.getLength());
            candidate.setOnErrorListener((p,what,extra)->{
                if(p==player){
                    Log.w("VirusScore","Local score decoder failed: "+track+" ("+what+", "+extra+")");
                    unavailable=track;dropPlayer();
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
                }catch(IllegalStateException ex){unavailable=track;dropPlayer();return;}
                startPrepared();
            });
            candidate.prepareAsync();
        }catch(Exception ex){
            Log.w("VirusScore","Local score unavailable: "+track,ex);
            unavailable=track;
            if(candidate==player)dropPlayer();
        }
    }
    private void startPrepared(){
        if(!prepared||seeking||!active||!master||level==0)return;
        mix();
        if(player==null)return;
        try{if(!player.isPlaying())player.start();}catch(IllegalStateException ex){unavailable=scene;dropPlayer();}
    }
    private void dropPlayer(){
        MediaPlayer current=player;player=null;prepared=false;seeking=false;
        if(current!=null)current.release();
    }
}
