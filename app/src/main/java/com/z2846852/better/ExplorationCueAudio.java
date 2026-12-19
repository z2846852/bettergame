package com.z2846852.better;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.view.View;

/** Original two short event chimes; no continuous sound and no network. */
final class ExplorationCueAudio {
    private SoundPool pool;
    private int sample,finish;
    private boolean sampleReady,finishReady,enabled=true;
    ExplorationCueAudio(Context context,View owner) {
        try {
            pool=new SoundPool.Builder().setMaxStreams(1).setAudioAttributes(
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
            pool.setOnLoadCompleteListener((p,id,status)->{
                if(id==sample)sampleReady=status==0;
                if(id==finish)finishReady=status==0;
            });
            sample=pool.load(context,R.raw.exploration_signal_sample,1);
            finish=pool.load(context,R.raw.exploration_signal_complete,1);
        } catch(RuntimeException ignored) { close(); }
        owner.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener(){
            public void onViewAttachedToWindow(View v){}
            public void onViewDetachedFromWindow(View v){close();}
        });
    }
    boolean toggle(){enabled=!enabled;if(!enabled&&pool!=null)pool.autoPause();return enabled;}
    void setEnabled(boolean value){enabled=value;}
    void play(int kind){
        if(!enabled||pool==null)return;
        int id=kind==2?(finishReady?finish:0):(sampleReady?sample:0);
        if(id!=0)pool.play(id,.55f,.55f,1,0,1);
    }
    private void close(){if(pool!=null){pool.release();pool=null;}}
}
