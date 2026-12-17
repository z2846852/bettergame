package com.z2846852.better;

import android.content.SharedPreferences;

/** A single preference transaction per purchase, upgrade or settlement. Separate sandbox. */
final class VirusProfile {
    final SharedPreferences prefs;
    int stage,coins,power,rate,side,side2,crystals,cores,best,rarity,misses,kills,clears,failures,claimed,record;
    final int[] weapon=new int[VirusBalance.WEAPONS.length];
    final int[] owned=new int[9],equipped=new int[3];
    boolean randomRewards,assist;
    private String improvedKey;
    private int improvedStars;
    int stars(int mode,int level){return VirusBalance.limit(prefs.getInt("stars."+mode+"."+level,0),0,3);}
    void recordStars(int mode,int level,int stars){
        if(mode==VirusBalance.ENDLESS||stars<=stars(mode,level))return;
        improvedKey="stars."+mode+"."+level;improvedStars=Math.min(3,stars);
    }
    VirusProfile(SharedPreferences p,boolean sandbox){
        prefs=p;
        stage=VirusBalance.limit(p.getInt("level",sandbox?30:1),1,VirusBalance.MAX_STAGE);
        coins=Math.max(0,p.getInt("coins",sandbox?10000000:100));power=VirusBalance.limit(p.getInt("power",sandbox?25:1),1,100);
        rate=VirusBalance.limit(p.getInt("rate",sandbox?25:1),1,100);
        side=VirusBalance.limit(p.getInt("side",sandbox?3:0),0,9);side2=VirusBalance.limit(p.getInt("side2",sandbox?4:0),0,9);
        if(VirusBalance.unlock(side)>stage)side=0;if(side2==side||VirusBalance.unlock(side2)>stage)side2=0;
        for(int i=0;i<weapon.length;i++)weapon[i]=VirusBalance.limit(p.getInt("weapon"+i,i==side?p.getInt("sideLevel",sandbox?25:1):sandbox?25:1),1,100);
        crystals=Math.max(0,p.getInt("crystals",sandbox?10000:0));cores=Math.max(0,p.getInt("cores",sandbox?10000:0));
        best=p.getInt("best",0);rarity=VirusBalance.limit(p.getInt("rarity",-1),-1,4);
        for(int i=0;i<owned.length;i++)owned[i]=VirusBalance.limit(p.getInt("gear"+i,-1),-1,4);
        for(int i=0;i<equipped.length;i++)equipped[i]=VirusBalance.limit(p.getInt("equip"+i,-1),-1,2);
        misses=VirusBalance.limit(p.getInt("misses",0),0,29);kills=p.getInt("kills",0);clears=p.getInt("clears",0);failures=p.getInt("failures",0);
        claimed=p.getInt("claimed",0);record=p.getInt("record",0);randomRewards=p.getBoolean("randomRewards",true);assist=p.getBoolean("assist",true);
    }
    static int add(int a,int b){return (int)Math.min(Integer.MAX_VALUE,Math.max(0L,(long)a+b));}
    int bonus(){return rarity<0?0:VirusBalance.rarityBonus(rarity);}
    VirusGear.Stats stats(){return VirusGear.stats(owned,equipped);}
    int acquire(int slot,int set,int quality){int i=VirusGear.index(slot,set);if(owned[i]>=quality){crystals=add(crystals,quality+1);return 0;}owned[i]=quality;if(equipped[slot]<0)equipped[slot]=set;return 1;}
    boolean save(){
        SharedPreferences.Editor e=prefs.edit().putInt("saveVersion",3).putInt("level",stage).putInt("coins",coins).putInt("power",power).putInt("rate",rate).putInt("side",side).putInt("side2",side2).putInt("sideLevel",weapon[side])
            .putInt("crystals",crystals).putInt("cores",cores).putInt("best",best).putInt("rarity",rarity).putInt("misses",misses).putInt("kills",kills).putInt("clears",clears).putInt("failures",failures).putInt("claimed",claimed).putInt("record",record).putBoolean("randomRewards",randomRewards).putBoolean("assist",assist);
        if(improvedKey!=null)e.putInt(improvedKey,improvedStars);
        for(int i=0;i<weapon.length;i++)e.putInt("weapon"+i,weapon[i]);for(int i=0;i<owned.length;i++)e.putInt("gear"+i,owned[i]);for(int i=0;i<equipped.length;i++)e.putInt("equip"+i,equipped[i]);boolean written=e.commit();if(written)improvedKey=null;return written;
    }
    int milestones(){
        if(stage==VirusBalance.MAX_STAGE){
            for(int mode=0;mode<VirusBalance.MODES.length;mode++){
                if(stars(mode,stage)>0)return stage/5;
            }
        }
        return (stage-1)/5;
    }
}
