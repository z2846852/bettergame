package com.z2846852.better;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Random;

/** Original offline synthesized PCM samples. SoundPool loads asynchronously. */
final class VirusAudio {
    private SoundPool pool;
    private final int[] ids=new int[2];
    private final boolean[] ready=new boolean[2];
    private long last;
    VirusAudio(Context context){
        try{
            pool=new SoundPool.Builder().setMaxStreams(3).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
            pool.setOnLoadCompleteListener((p,id,status)->{for(int i=0;i<ids.length;i++)if(ids[i]==id)ready[i]=status==0;});
            for(int i=0;i<2;i++){File f=new File(context.getCacheDir(),"virus_v3_"+i+".wav");if(!f.isFile())write(f,i);ids[i]=pool.load(f.getAbsolutePath(),1);}
        }catch(Exception e){release();}
    }
    private static void le(FileOutputStream out,int x,int n)throws IOException{for(int i=0;i<n;i++)out.write((x>>>(8*i))&255);}
    private static void write(File f,int kind)throws IOException{
        int hz=22050,n=kind==0?2200:10500;Random rng=new Random(31+kind);
        try(FileOutputStream out=new FileOutputStream(f)){
            out.write(new byte[]{82,73,70,70});le(out,36+n*2,4);out.write(new byte[]{87,65,86,69,102,109,116,32});le(out,16,4);le(out,1,2);le(out,1,2);le(out,hz,4);le(out,hz*2,4);le(out,2,2);le(out,16,2);out.write(new byte[]{100,97,116,97});le(out,n*2,4);
            for(int i=0;i<n;i++){double t=i/(double)hz,u=i/(double)n,env=Math.pow(1-u,2)*Math.min(1,i/60.0);double s=kind==0?Math.sin(2*Math.PI*(520*t-950*t*t))*.55+(rng.nextDouble()*2-1)*.3:Math.sin(2*Math.PI*(110*t+70*t*t))*.5+Math.sin(2*Math.PI*440*t)*.15+(rng.nextDouble()*2-1)*.32;le(out,(int)(s*env*18000),2);}
        }
    }
    void play(int i){if(pool==null||!ready[i])return;long now=android.os.SystemClock.uptimeMillis();if(i==0&&now-last<65)return;last=now;pool.play(ids[i],.6f,.6f,i+1,0,1);}
    void release(){if(pool!=null){pool.release();pool=null;}}
}
