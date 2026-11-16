package com.z2846852.better;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;

/** Original, generated, looping liminal ambient score. No downloaded music,
 * copyrighted melodies, internet, MIDI synthesizer, or audio permission. */
public final class BackroomsAudio {
    private AudioTrack track;
    private boolean enabled=true;
    public boolean enabled(){return enabled;}
    public void setEnabled(boolean on){enabled=on;if(!on)stop();else start();}
    public void start(){
        if(!enabled)return;
        try{
            if(track==null){
                final int rate=22050,seconds=8,samples=rate*seconds;
                short[] pcm=new short[samples];
                double[] frequencies={82.41,110.00,123.47,146.83,164.81,196.0};
                for(int i=0;i<samples;i++){
                    double t=i/(double)rate;
                    // Crossfade 4 peaceful but uneasy clusters, layered with
                    // low fluorescent hum and air ventilation noise.
                    double f=frequencies[((int)(t/2)*2)%frequencies.length];
                    double f2=frequencies[(((int)(t/2)*2)+3)%frequencies.length];
                    double pad=(Math.sin(t*2*Math.PI*f)+
                            .60*Math.sin(t*2*Math.PI*f2+0.8)+
                            .25*Math.sin(t*2*Math.PI*(f*.50)+1.9))*.055;
                    double hum=.024*Math.sin(t*2*Math.PI*60)+
                            .008*Math.sin(t*2*Math.PI*120);
                    double hiss=.012*(Math.sin(t*1471.31)*Math.sin(t*247.77));
                    double fade=Math.min(1,Math.min(t,8-t)*2.2);
                    pcm[i]=(short)Math.max(-32767,Math.min(32767,
                            (pad+hum+hiss)*fade*32767));
                }
                track=new AudioTrack.Builder().setAudioAttributes(
                        new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                        .setAudioFormat(new AudioFormat.Builder().setSampleRate(rate)
                                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                        .setBufferSizeInBytes(pcm.length*2)
                        .setTransferMode(AudioTrack.MODE_STATIC).build();
                if(track.getState()!=AudioTrack.STATE_INITIALIZED){
                    track.release();track=null;return;
                }
                track.write(pcm,0,pcm.length);
                track.setLoopPoints(0,pcm.length,-1);
                track.setVolume(.36f);
            }
            if(track.getPlayState()!=AudioTrack.PLAYSTATE_PLAYING)track.play();
        }catch(RuntimeException ex){release();}
    }
    public void stop(){
        try{if(track!=null&&track.getPlayState()==AudioTrack.PLAYSTATE_PLAYING)
            track.pause();}catch(IllegalStateException ignored){}
    }
    public void release(){
        if(track!=null){try{track.stop();}catch(IllegalStateException ignored){}
            track.release();track=null;}
    }
}
