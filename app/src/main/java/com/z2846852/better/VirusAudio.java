package com.z2846852.better;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.os.SystemClock;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

final class VirusAudio {
    static final int SHOT=0,HIT=1,POP=2,SPLIT=3,CRIT=4,SHIELD=5,WARNING=6,BOSS=7,SPREAD=8,MISSILE=9,LASER=10,CHAIN=11,GRAVITY=12,FROST=13,FISSION=14,TURRET=15,BLADE=16,SKILL=17,BOOST=18,UPGRADE=19,REWARD=20,WIN=21,LOSE=22,WAVE=23,CLICK=24;
    static final int EVENT_READY=25, EVENT_SUCCESS=26, EVENT_MISSED=27, EVENT_CHECKPOINT=28, EVENT_COUNTER=29;
    static final String[] LABELS={"主炮射击","命中","击破","分裂","暴击","护盾","Boss预警","Boss击破","散射炮","导弹","激光","电弧","黑洞","冰冻炮","裂变炮","炮台","飞刀","主动技能","连击强化","升级","补给到账","胜利","失败","下一波","点击",
        "关卡挑战开始","挑战完成","挑战结束","挑战进度","闪避反击"};
    private static final String[] BASE={"shot.wav","hit.wav","pop.wav","split.wav","crit.wav","shield.wav","warning.wav","boss.wav","spread.wav","missile.wav","laser.wav","chain.wav","gravity.wav","frost.wav","fission.wav","turret.wav","blade.wav","skill.wav","boost.wav","upgrade.wav","reward.wav","win.wav","lose.wav","wave.wav","click.wav"};
    private static final String[] EVENTS={"route_ready.wav","route_success.wav","route_missed.wav","route_checkpoint.wav","counter.wav","route_ready_alt.wav","route_success_alt.wav","route_missed_alt.wav"};
    private static final int[] GAP={125,100,75,100,160,250,300,450,250,250,250,250,300,250,250,250,250,250,300,300,300,450,450,300,80,
        350,420,360,330,240};
    private static final float[] GAIN={.20f,.23f,.53f,.58f,.45f,.75f,.65f,.85f,.34f,.48f,.44f,.40f,.46f,.40f,.45f,.31f,.35f,.65f,.72f,.70f,.75f,.78f,.68f,.65f,.35f,
        .79f,.85f,.56f,.58f,.79f};
    private final int[] ids=new int[BASE.length+EVENTS.length];
    private final boolean[] ready=new boolean[ids.length];
    private final long[] last=new long[LABELS.length];
    private SoundPool pool;
    private boolean enabled=true;
    private float volume=.75f;
    private long cueUntil=0;
    private long lastAttention=-1000, lastWeapon=-1000;
    private int texture=0;

    VirusAudio(Context c) {
        try {
            pool=new SoundPool.Builder().setMaxStreams(6).setAudioAttributes(
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
            pool.setOnLoadCompleteListener((p,id,status)->{
                for(int i=0;i<ids.length;i++) if(ids[i]==id) ready[i]=status==0;
            });
            File dir=new File(c.getCacheDir(),"virus_audio_"+BuildConfig.VERSION_CODE);
            if(!dir.isDirectory()&&!dir.mkdirs()) throw new IOException("cache");
            try(ZipInputStream zip=new ZipInputStream(c.getAssets().open("virus/audio.zip"))) {
                ZipEntry entry;
                while((entry=zip.getNextEntry())!=null){
                    int i=java.util.Arrays.asList(BASE).indexOf(entry.getName());
                    if(i>=0) load(i,dir,BASE[i],zip);
                }
            } catch(IOException ex) {
                android.util.Log.w("VirusAudio","Original sounds unavailable",ex);
            }
            for(int i=0;i<EVENTS.length;i++){
                try(InputStream in=c.getAssets().open("virus/cues/"+EVENTS[i])){
                    load(BASE.length+i,dir,EVENTS[i],in);
                }catch(IOException ex){
                    android.util.Log.w("VirusAudio","Optional sound unavailable: "+EVENTS[i],ex);
                }
            }
        } catch(Exception ex) {
            android.util.Log.e("VirusAudio","SoundPool setup failed",ex);
            release();
        }
    }

    private void load(int slot,File dir,String name,InputStream in)throws IOException {
        File f=new File(dir,name);
        try(FileOutputStream out=new FileOutputStream(f)){
            byte[] buf=new byte[8192];
            int n,total=0;
            while((n=in.read(buf))!=-1){
                total+=n;
                if(total>256000) throw new IOException("sample too large");
                out.write(buf,0,n);
            }
        }
        ids[slot]=pool.load(f.getAbsolutePath(),1);
    }

    void configure(boolean on,int percent) {
        enabled=on;
        volume=Math.max(0,Math.min(100,percent))/100f;
        if(!on||volume==0) pause();
    }

    void play(int cue) { emit(cue,cue); }

    // Odd contract family uses a second pitch contour, not a louder sample.
    // An unavailable optional variant falls back to the same semantic cue.
    void event(int cue,int family) {
        if(cue<EVENT_READY||cue>EVENT_COUNTER) return;
        int variant=cue<=EVENT_MISSED&&(family&1)!=0 ? LABELS.length+cue-EVENT_READY : cue;
        emit(cue,ready[variant]?variant:cue);
    }

    private void emit(int cue,int slot) {
        SoundPool p=pool;
        if(!enabled||volume<=0||p==null||cue<0||cue>=LABELS.length||!ready[slot])return;
        long now=SystemClock.uptimeMillis();
        if(last[cue]!=0&&now-last[cue]<GAP[cue])return;
        boolean routine=cue==SHOT||cue==HIT||cue==POP||cue==SPLIT;
        boolean critical=(cue>=EVENT_READY&&cue!=EVENT_CHECKPOINT)||cue==WARNING||cue==WIN||cue==LOSE||cue==BOSS;
        if(routine&&now<cueUntil)return;
        // Skip same-frame overlap between lesser contract cues, but never suppress
        // boss warnings or match end. A successful finish can interrupt readiness.
        if((cue==EVENT_READY||cue==EVENT_MISSED||cue==EVENT_CHECKPOINT)
                &&now-lastAttention<120)return;
        int priority=cue==SHOT||cue==HIT?1:cue==POP||cue==SPLIT?2:critical?6:4;
        float v=volume*GAIN[cue];
        float rate=1f;
        if(cue==HIT||cue==POP){
            texture=(texture+1)%3;
            rate=texture==0?.97f:texture==1?1.03f:1f;
        }
        if(p.play(ids[slot],v,v,priority,0,rate)!=0) {
            last[cue]=now;
            if(critical) {
                cueUntil=now+115;
                lastAttention=now;
            }
        }
    }

    void weapon(int id){
        if(id<1||id>9)return;
        int cue=SPREAD+id-1;
        long now=SystemClock.uptimeMillis(),before=last[cue];
        // Several automatic weapons may fire in the same frame. Preserve a single
        // distinct launch cue and leave room for a warning, rather than stacking both.
        if(now<cueUntil||now-lastWeapon<160)return;
        play(cue);
        if(last[cue]!=before)lastWeapon=last[cue];
    }
    void pause(){if(pool!=null)pool.autoPause();}
    void release(){if(pool!=null){pool.release();pool=null;}}
}
