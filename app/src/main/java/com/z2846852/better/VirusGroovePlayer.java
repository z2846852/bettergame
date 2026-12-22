package com.z2846852.better;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.util.Log;
import java.io.IOException;

/** Short dry drum samples on their own music bus. They cannot steal a dodge cue or buzzer. */
final class VirusGroovePlayer {
    private static final String ROOT="virus/groove/";
    private static final String[] FILES={"kick.wav","rim.wav","shake.wav","tom.wav","click.wav"};
    private final VirusBattleGroove clock=new VirusBattleGroove();
    private final int[] ids=new int[FILES.length], streams=new int[3];
    private final boolean[] ready=new boolean[FILES.length];
    private SoundPool pool;
    private int next;
    private long lastPoll;
    VirusGroovePlayer(Context app){
        try{
            pool=new SoundPool.Builder().setMaxStreams(streams.length).setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()).build();
            pool.setOnLoadCompleteListener((p,id,status)->{
                if(p==pool)for(int i=0;i<ids.length;i++)if(ids[i]==id)ready[i]=status==0;
            });
            for(int i=0;i<FILES.length;i++){
                try(AssetFileDescriptor a=app.getAssets().openFd(ROOT+FILES[i])){
                    ids[i]=pool.load(a,1);
                }catch(IOException|RuntimeException e){Log.w("VirusGroove","No instrument "+FILES[i],e);}
            }
        }catch(RuntimeException e){release();Log.w("VirusGroove","Optional percussion unavailable",e);}
    }
    boolean shouldPoll(long now){
        if(pool==null||now-lastPoll<24)return false;
        lastPoll=now;return true;
    }
    void beat(int ms,int bpm,int meter,int mood,float gain){
        int voice=clock.sample(ms,bpm,meter,mood);
        if(pool==null||voice<0||!ready[voice]||gain<=0)return;
        float v=gain*VirusBattleGroove.gain(voice);
        streams[next]=pool.play(ids[voice],v,v,1,0,1);next=(next+1)%streams.length;
    }
    void stop(){
        for(int i=0;i<streams.length;i++){
            if(pool!=null&&streams[i]!=0)pool.stop(streams[i]);
            streams[i]=0;
        }
        // Keep clock phase: resuming inside an already-played half-beat doesn't retrigger it.
    }
    void reset(){stop();clock.reset();lastPoll=0;}
    void release(){reset();if(pool!=null){pool.release();pool=null;}}
}
