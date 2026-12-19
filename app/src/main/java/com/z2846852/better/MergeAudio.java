package com.z2846852.better;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Original synthesized match-three SFX. Never uses copyrighted sound samples.
 * Procedural audio only: no system TTS engine, downloads or external media.
 */
public final class MergeAudio {
    private SoundPool pool;
    private boolean enabled=true;
    private final int[] soundIds=new int[7];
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
    }
    public void setEnabled(boolean on){enabled=on;}
    public boolean enabled(){return enabled;}
    public void merge(int value,int chain){
        if(!enabled)return;
        play(value>=512?2:chain>=3?1:0,.38f);
    }
    public void swap(){if(enabled)play(4,.36f);}
    public void trialFinished(boolean success){if(enabled)play(success?5:6,.48f);}
    public void special(){if(enabled)play(3,.60f);}
    private void play(int index,float volume){
        if(pool!=null&&soundIds[index]!=0)
            pool.play(soundIds[index],volume,volume,1,0,1);
    }
    private static void writeWav(File file,int theme)throws IOException{
        final int rate=22050,count=(int)(rate*(theme==3||theme>=5?.49:.23));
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
            double start=theme==0?523.25:theme==1?659.25:theme==2?783.99:theme==4?587.33:theme==5?523.25:392;
            double f=theme>=4?start*Math.pow(2,(theme==4?2:theme==5?5:-4)*(t<.08?0:t<.17?1:2)/12.0):start*(1+.36*Math.min(1,t/.18));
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
        releasePool();
    }
}
