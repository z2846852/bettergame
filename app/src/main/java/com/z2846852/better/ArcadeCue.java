package com.z2846852.better;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import java.util.HashSet;
import java.util.Set;

/** Original locally bundled cues assigned to tell / dodge / strike / cancel. */
final class ArcadeCue {
    private SoundPool pool;
    private final int[] samples=new int[5];
    private final Set<Integer> ready=new HashSet<>();
    private int last;
    boolean enabled=true;
    ArcadeCue(Context context){
        try{
            pool=new SoundPool.Builder().setMaxStreams(1)
                    .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_GAME)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()).build();
            pool.setOnLoadCompleteListener((p,id,status)->{if(p==pool&&status==0)ready.add(id);});
            samples[ArcadeSignal.TELL]=pool.load(context,R.raw.arcade_signal_tell,1);
            samples[ArcadeSignal.DODGED]=pool.load(context,R.raw.arcade_signal_dodge,1);
            samples[ArcadeSignal.HIT]=pool.load(context,R.raw.arcade_signal_hit,1);
            samples[ArcadeSignal.BROKEN]=pool.load(context,R.raw.arcade_signal_break,1);
        }catch(RuntimeException ignored){close();}
    }
    void play(int event){
        if(!enabled||pool==null||event<=0||event>=samples.length||!ready.contains(samples[event]))return;
        stop();
        last=pool.play(samples[event],.53f,.53f,1,0,1);
    }
    void stop(){if(pool!=null&&last!=0){pool.stop(last);last=0;}}
    void close(){if(pool!=null){stop();pool.release();pool=null;}ready.clear();}
}
