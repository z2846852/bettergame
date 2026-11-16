package com.z2846852.better;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.speech.tts.TextToSpeech;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Locale;

/**
 * Original synthesized match-three SFX. Never uses copyrighted sound samples.
 * Optional system TTS provides generic short English achievement phrases.
 */
public final class MergeAudio {
    private SoundPool pool;
    private TextToSpeech voice;
    private boolean voiceReady=false,enabled=true;
    private final int[] soundIds=new int[4];
    public MergeAudio(Context context){
        try{
            pool=new SoundPool.Builder().setMaxStreams(5).setAudioAttributes(
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .build();
            for(int i=0;i<soundIds.length;i++){
                File wav=new File(context.getCacheDir(),"better_merge_tone_"+i+".wav");
                if(!wav.exists())writeWav(wav,i);
                soundIds[i]=pool.load(wav.getAbsolutePath(),1);
            }
        }catch(RuntimeException | IOException ex){releasePool();}
        try{
            voice=new TextToSpeech(context,status->{
                if(status==TextToSpeech.SUCCESS&&voice!=null){
                    voiceReady=voice.setLanguage(Locale.US)>=TextToSpeech.LANG_AVAILABLE;
                    voice.setSpeechRate(1.08f);
                }
            });
        }catch(RuntimeException ignored){voice=null;}
    }
    public void setEnabled(boolean on){enabled=on;}
    public boolean enabled(){return enabled;}
    public void merge(int value,int chain){
        if(!enabled)return;
        play(value>=512?2:chain>=3?1:0,.38f);
        if(voiceReady&&voice!=null){
            String phrase=value>=1024?"Unbelievable!":
                    chain>=5?"Incredible!":chain>=3?"Excellent!":null;
            if(phrase!=null){
                voice.speak(phrase,TextToSpeech.QUEUE_FLUSH,null,
                        "better-merge-"+value+"-"+chain);
            }
        }
    }
    public void special(){if(enabled)play(3,.60f);}
    private void play(int index,float volume){
        if(pool!=null&&soundIds[index]!=0)
            pool.play(soundIds[index],volume,volume,1,0,1);
    }
    private static void writeWav(File file,int theme)throws IOException{
        final int rate=22050,count=(int)(rate*(theme==3?.49:.23));
        final ByteBuffer out=ByteBuffer.allocate(44+count*2)
                .order(ByteOrder.LITTLE_ENDIAN);
        out.put(new byte[]{'R','I','F','F'}).putInt(36+count*2);
        out.put(new byte[]{'W','A','V','E','f','m','t',' '});
        out.putInt(16).putShort((short)1).putShort((short)1);
        out.putInt(rate).putInt(rate*2).putShort((short)2)
                .putShort((short)16);
        out.put(new byte[]{'d','a','t','a'}).putInt(count*2);
        for(int i=0;i<count;i++){
            double t=i/(double)rate;
            double start=theme==0?523.25:theme==1?659.25:theme==2?783.99:392;
            double f=start*(1+.36*Math.min(1,t/.18));
            double env=Math.pow(Math.max(0,1-t/(count/(double)rate)),1.6);
            double note=(Math.sin(2*Math.PI*f*t)*.60+
                         Math.sin(2*Math.PI*f*2*t)*.24+
                         Math.sin(2*Math.PI*(f*1.5)*t)*.14)*env*.31;
            out.putShort((short)Math.round(Math.max(-1,Math.min(1,note))*32767));
        }
        try(FileOutputStream stream=new FileOutputStream(file)){
            stream.write(out.array());
        }
    }
    private void releasePool(){if(pool!=null){pool.release();pool=null;}}
    public void release(){
        if(voice!=null){voice.stop();voice.shutdown();voice=null;}
        releasePool();
    }
}
