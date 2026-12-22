package com.z2846852.better;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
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
    static final int EVENT_READY=25, EVENT_SUCCESS=26, EVENT_MISSED=27, EVENT_CHECKPOINT=28, EVENT_COUNTER=29, DODGE_WARNING=30, BOSS_ARRIVAL=31, SHIELD_BREAK=32, LAUNCH=33, CORE_BLAST=34, CORE_GUARD=35;
    static final String[] LABELS={"主炮射击","命中","击破","分裂","暴击","护盾","Boss预警","Boss击破","散射炮","导弹","激光","电弧","黑洞","冰冻炮","裂变炮","炮台","飞刀","主动技能","连击强化","升级","补给到账","胜利","失败","下一波","点击",
        "关卡挑战开始","挑战完成","挑战结束","挑战进度","闪避反击","红圈闪避","Boss入场","护盾破裂","出击","核心引爆","核心回收"};
    private static final String[] BASE={"shot.wav","hit.wav","pop.wav","split.wav","crit.wav","shield.wav","warning.wav","boss.wav","spread.wav","missile.wav","laser.wav","chain.wav","gravity.wav","frost.wav","fission.wav","turret.wav","blade.wav","skill.wav","boost.wav","upgrade.wav","reward.wav","win.wav","lose.wav","wave.wav","click.wav"};
    private static final String[] EVENTS={"route_ready.wav","route_success.wav","route_missed.wav","route_checkpoint.wav","counter.wav","route_ready_alt.wav","route_success_alt.wav","route_missed_alt.wav","dodge_warning.wav","boss_arrival.wav","shield_break.wav"};
    private static final int[] GAP={125,100,75,100,160,250,300,450,250,250,250,250,300,250,250,250,250,250,300,300,300,450,450,300,80,
        350,420,360,330,240,270,430,360,750,250,250};
    private static final float[] GAIN={.20f,.23f,.53f,.58f,.45f,.75f,.65f,.85f,.34f,.48f,.44f,.40f,.46f,.40f,.45f,.31f,.35f,.65f,.72f,.70f,.75f,.78f,.68f,.65f,.35f,
        .79f,.85f,.56f,.58f,.79f,.77f,.69f,.84f,.67f,.84f,.73f};
    private static final String[] CAMPAIGN={"launch.wav","boss_01_arrive.wav","boss_02_arrive.wav",
        "boss_03_arrive.wav","boss_04_arrive.wav","boss_05_arrive.wav","boss_06_arrive.wav",
        "boss_07_arrive.wav","boss_08_arrive.wav","chain_reward.wav"};
    private static final int CAMPAIGN_SLOT=BASE.length+EVENTS.length;
    private static final int REUSE_SLOT=CAMPAIGN_SLOT+CAMPAIGN.length;
    // Keep this lane order paired with VirusReuseAudioCatalog.GROUPS.
    private static final int[] REUSE_CUES={SHOT,HIT,POP,SPLIT,CRIT,SHIELD,DODGE_WARNING,SHIELD_BREAK,
            WAVE,REWARD,SPREAD,MISSILE,LASER,CHAIN,GRAVITY,FROST,FISSION,TURRET,BLADE};
    private static final int CORE_SLOT=REUSE_SLOT+VirusReuseAudioCatalog.cueCount();
    private final int[] ids=new int[CORE_SLOT+2];
    private final int[] accepted=new int[LABELS.length];
    private final VirusScore score;
    private int bossKind=-1, battleChapter, battleStage;
    private boolean inBattle;
    private final boolean[] ready=new boolean[ids.length];
    private final long[] last=new long[LABELS.length];
    private SoundPool pool;
    private boolean enabled=true;
    private float volume=.75f;
    private long cueUntil=0;
    private long lastAttention=-1000, lastWeapon=-1000, dangerUntil;
    private int texture=0, recentWeapon=0, nextMixedStream;
    private final int[] mixedStreams=new int[6], priorityStreams=new int[6];
    private int nextPriorityStream;

    VirusAudio(Context c) {
        score=new VirusScore(c);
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
            for(int i=0;i<CAMPAIGN.length;i++){
                try(AssetFileDescriptor asset=c.getAssets().openFd(VirusScoreCatalog.ROOT+CAMPAIGN[i])){
                    ids[CAMPAIGN_SLOT+i]=pool.load(asset,1);
                }catch(IOException|RuntimeException ex){
                    android.util.Log.w("VirusAudio","Campaign sound unavailable: "+CAMPAIGN[i],ex);
                }
            }
            String[] coreSounds={"core_blast.wav","core_guard.wav"};
            for(int i=0;i<coreSounds.length;i++){
                try(AssetFileDescriptor a=c.getAssets().openFd("virus/groove/"+coreSounds[i])){
                    ids[CORE_SLOT+i]=pool.load(a,1);
                }catch(IOException|RuntimeException ex){android.util.Log.w("VirusAudio","Optional core sound unavailable",ex);}
            }
            // Short PCM sounds are preloaded asynchronously by SoundPool, like
            // existing cues. Until ready, playback stays on the semantic original.
            for(int i=0;i<VirusReuseAudioCatalog.cueCount();i++){
                String name=VirusReuseAudioCatalog.cue(i);
                try(AssetFileDescriptor asset=c.getAssets().openFd(name)){
                    ids[REUSE_SLOT+i]=pool.load(asset,1);
                }catch(IOException|RuntimeException ex){
                    android.util.Log.w("VirusAudio","Reusable sound unavailable: "+name,ex);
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
        if(!on||volume==0) stopCues();
    }

    void configureMusic(boolean on,int percent){score.configure(on,percent);}
    void startBattle(int chapter,int stage){
        inBattle=true;bossKind=-1;battleChapter=chapter;battleStage=stage;
        java.util.Arrays.fill(accepted,0);
        score.startSector(chapter,stage);
        play(LAUNCH);
    }
    void nextSector(int chapter){nextSector(chapter,battleStage+5*Math.floorMod(chapter-battleChapter,5));}
    void nextSector(int chapter,int stage){
        bossKind=-1;battleChapter=chapter;battleStage=stage;
        score.nextSector(chapter,stage);
    }
    void enterBoss(int kind){bossKind=Math.floorMod(kind,8);score.boss(bossKind,battleStage);}
    void resumeBattle(){if(inBattle)score.resume();}
    void leaveBattle(){inBattle=false;bossKind=-1;score.leave();}

    void groove(int mood){if(inBattle)score.beat(mood);}

    void play(int cue){playAt(cue,0);}
    void playAt(int cue,float pan) {
        if(cue<0||cue>=LABELS.length)return;
        if(cue==WIN||cue==LOSE)score.suspend();
        int slot=cue>=DODGE_WARNING?BASE.length+8+cue-DODGE_WARNING:cue;
        if(cue==CORE_BLAST||cue==CORE_GUARD){
            int i=CORE_SLOT+cue-CORE_BLAST;slot=ready[i]?i:cue==CORE_BLAST?MISSILE:SHIELD;
        }else if(cue==LAUNCH)slot=ready[CAMPAIGN_SLOT]?CAMPAIGN_SLOT:WAVE;
        else if(cue==BOSS_ARRIVAL&&bossKind>=0&&ready[CAMPAIGN_SLOT+bossKind+1])slot=CAMPAIGN_SLOT+bossKind+1;
        else if(cue==REWARD&&inBattle&&ready[CAMPAIGN_SLOT+9])slot=CAMPAIGN_SLOT+9;
        else if(cue>=DODGE_WARNING&&!ready[slot])slot=cue==SHIELD_BREAK?SHIELD:WARNING;
        emit(cue,slot,pan);
    }

    // Odd contract family uses a second pitch contour, not a louder sample.
    // An unavailable optional variant falls back to the same semantic cue.
    void event(int cue,int family) {
        if(cue<EVENT_READY||cue>EVENT_COUNTER) return;
        int variant=cue<=EVENT_MISSED&&(family&1)!=0 ? BASE.length+5+cue-EVENT_READY : cue;
        emit(cue,ready[variant]?variant:cue,0);
    }

    private void emit(int cue,int slot,float pan) {
        SoundPool p=pool;
        if(!enabled||volume<=0||p==null||cue<0||cue>=LABELS.length)return;
        int assetSlot=inBattle?reuseSlot(cue,slot):slot;
        if(!ready[assetSlot])return;
        long now=SystemClock.uptimeMillis();
        if(last[cue]!=0&&now-last[cue]<GAP[cue])return;
        boolean danger=cue==WARNING||cue==DODGE_WARNING||cue==BOSS_ARRIVAL;
        boolean finish=cue==WIN||cue==LOSE;
        boolean armorImpact=cue==SHIELD_BREAK;
        boolean routine=cue==SHOT||cue==HIT||cue==POP||cue==SPLIT;
        boolean core=cue==CORE_BLAST||cue==CORE_GUARD;
        boolean critical=danger||finish||armorImpact||cue==BOSS||core
                ||(cue>=EVENT_READY&&cue<=EVENT_COUNTER&&cue!=EVENT_CHECKPOINT);
        if((!danger&&!finish&&now<dangerUntil)||(routine&&now<cueUntil))return;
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
        // Protect the first attack of consequential cues, not their volume alone.
        // A terminal cue supersedes every previous cue; armor damage may duck
        // routine shots, but doesn't interrupt the already announced warning.
        if(danger||finish||armorImpact)stopMixed(p);
        if(finish)stopPriority(p);
        int stream=p.play(ids[assetSlot],v*VirusBattleGroove.ear(pan,false),v*VirusBattleGroove.ear(pan,true),priority,0,rate);
        if(stream!=0) {
            accepted[cue]=(accepted[cue]+1)%VirusReuseAudioCatalog.CUE_VARIANTS;
            last[cue]=now;
            if(critical){cueUntil=now+115;lastAttention=now;}
            if(danger)dangerUntil=now+155;
            if(danger||armorImpact||cue==BOSS)score.duck(danger?540:380);
            else if(cue==EVENT_SUCCESS||cue==REWARD||core)score.duck(core?315:460);
            if(danger||finish){
                priorityStreams[nextPriorityStream]=stream;
                nextPriorityStream=(nextPriorityStream+1)%priorityStreams.length;
            }else{
                mixedStreams[nextMixedStream]=stream;
                nextMixedStream=(nextMixedStream+1)%mixedStreams.length;
            }
        }
    }

    private int reuseSlot(int cue,int original){
        for(int group=0;group<REUSE_CUES.length;group++)if(REUSE_CUES[group]==cue){
            int index=VirusReuseAudioCatalog.cueIndex(group,accepted[cue],battleChapter);
            int candidate=REUSE_SLOT+index;
            return ready[candidate]?candidate:original;
        }
        return original;
    }

    private void stopMixed(SoundPool p){
        for(int i=0;i<mixedStreams.length;i++)if(mixedStreams[i]!=0){
            p.stop(mixedStreams[i]);mixedStreams[i]=0;
        }
    }
    void weapons(int firedMask){
        long now=SystemClock.uptimeMillis();
        if(firedMask==0||now<cueUntil||now<dangerUntil||now-lastWeapon<160)return;
        int eligible=0;
        for(int id=1;id<=9;id++){
            int cue=SPREAD+id-1;
            if((firedMask&(1<<id))!=0&&ready[cue]&&(last[cue]==0||now-last[cue]>=GAP[cue]))eligible|=1<<id;
        }
        int id=VirusAudioRules.nextWeapon(eligible,recentWeapon);
        if(id==0)return;
        int cue=SPREAD+id-1;
        long before=last[cue];
        play(cue);
        if(last[cue]!=before){lastWeapon=last[cue];recentWeapon=id;}
    }
    private void stopPriority(SoundPool p){
        for(int i=0;i<priorityStreams.length;i++)if(priorityStreams[i]!=0){
            p.stop(priorityStreams[i]);priorityStreams[i]=0;
        }
    }

    private void stopCues(){
        if(pool!=null){stopMixed(pool);stopPriority(pool);}
        cueUntil=dangerUntil=0;
    }
    void pause(){stopCues();score.suspend();}
    void release(){leaveBattle();score.release();if(pool!=null){pool.release();pool=null;}}
}
