package com.z2846852.better;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.os.SystemClock;
import java.io.*;
import java.util.zip.*;
final class VirusAudio {
 static final int SHOT=0,HIT=1,POP=2,SPLIT=3,CRIT=4,SHIELD=5,WARNING=6,BOSS=7,SPREAD=8,MISSILE=9,LASER=10,CHAIN=11,GRAVITY=12,FROST=13,FISSION=14,TURRET=15,BLADE=16,SKILL=17,BOOST=18,UPGRADE=19,REWARD=20,WIN=21,LOSE=22,WAVE=23,CLICK=24;
 static final String[] LABELS={"主炮射击","命中","击破","分裂","暴击","护盾","Boss预警","Boss击破","散射炮","导弹","激光","电弧","黑洞","冰冻炮","裂变炮","炮台","飞刀","主动技能","连击强化","升级","补给到账","胜利","失败","下一波","点击"};
 private static final String[] NAMES={"shot.wav","hit.wav","pop.wav","split.wav","crit.wav","shield.wav","warning.wav","boss.wav","spread.wav","missile.wav","laser.wav","chain.wav","gravity.wav","frost.wav","fission.wav","turret.wav","blade.wav","skill.wav","boost.wav","upgrade.wav","reward.wav","win.wav","lose.wav","wave.wav","click.wav"};
 private static final int[] GAP={125,100,75,100,160,250,300,450,250,250,250,250,300,250,250,250,250,250,300,300,300,450,450,300,80};
 private static final float[] GAIN={.20f,.23f,.53f,.58f,.45f,.75f,.65f,.85f,.34f,.48f,.44f,.40f,.46f,.40f,.45f,.31f,.35f,.65f,.72f,.70f,.75f,.78f,.68f,.65f,.35f};
 private final int[] ids=new int[NAMES.length];
 private final boolean[] ready=new boolean[NAMES.length];
 private final long[] last=new long[NAMES.length];
 private SoundPool pool;private boolean enabled=true;private float volume=.75f;
 VirusAudio(Context c){
  try{
   pool=new SoundPool.Builder().setMaxStreams(6).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
   pool.setOnLoadCompleteListener((p,id,status)->{for(int i=0;i<ids.length;i++)if(ids[i]==id)ready[i]=status==0;});
   File dir=new File(c.getCacheDir(),"virus_audio_"+BuildConfig.VERSION_CODE);if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException("cache");
   try(ZipInputStream zip=new ZipInputStream(c.getAssets().open("virus/audio.zip"))){ZipEntry e;byte[] buf=new byte[8192];while((e=zip.getNextEntry())!=null){
    int i=java.util.Arrays.asList(NAMES).indexOf(e.getName());if(i<0)continue;
    File f=new File(dir,NAMES[i]);try(FileOutputStream out=new FileOutputStream(f)){int n;long size=0;while((n=zip.read(buf))!=-1){size+=n;if(size>256000)throw new IOException("sample too large");out.write(buf,0,n);}}ids[i]=pool.load(f.getAbsolutePath(),1);
   }}
  }catch(Exception e){android.util.Log.e("VirusAudio","Resource pack loading failed",e);release();}
 }
 void configure(boolean on,int percent){enabled=on;volume=Math.max(0,Math.min(100,percent))/100f;if(!on&&pool!=null)pool.autoPause();}
 void play(int i){if(!enabled||pool==null||i<0||i>=ids.length||!ready[i])return;long now=SystemClock.uptimeMillis();if(last[i]!=0&&now-last[i]<GAP[i])return;last[i]=now;int priority=i==SHOT||i==HIT?1:i==POP||i==SPLIT?2:4;float v=volume*GAIN[i];pool.play(ids[i],v,v,priority,0,1);}
 void weapon(int id){if(id>=1&&id<=9)play(SPREAD+id-1);}
 void pause(){if(pool!=null)pool.autoPause();}
 void release(){if(pool!=null){pool.release();pool=null;}}
}
