package com.z2846852.better;

/** Original balance v2; values are design targets, not extracted commercial data. */
final class VirusBalance {
    static final int VERSION=4,MAX_STAGE=150,MAX_UPGRADE=100;
    static final int NORMAL=0,HARD=1,NIGHTMARE=2,ENDLESS=3,CHALLENGE=4;
    static final String[] MODES={"普通","困难","噩梦","无尽","裂变挑战"};
    static final String[] WEAPONS={"空槽","散射炮","追踪导弹","贯穿激光","电弧","黑洞","冰冻炮","裂变炮","炮台","环绕飞刀"};
    static final int[] UNLOCK={1,2,4,7,10,13,16,19,23,27};
    static final int[] HP={18,20,22,25,28,31,35,39,44,49,55,62,69,78,87,98,109,122,137,153,171,192,215,240,269,301,337,377,422,472};
    static final int[] COUNT={8,10,11,12,9,14,14,16,17,14,20,21,22,24,18,25,27,28,30,22,32,33,35,37,27,39,41,43,45,32};
    static final int[] SECONDS={35,40,45,50,65,55,55,60,60,75,65,70,70,75,85,75,80,80,85,95,90,90,95,95,110,100,105,105,110,135};
    static final int[] GOLD={80,110,140,170,250,220,260,300,340,500,440,500,560,620,850,750,820,900,980,1300,1150,1250,1360,1480,2000,1750,1900,2100,2300,3500};
    static int limit(int n,int lo,int hi){return Math.max(lo,Math.min(hi,n));}
    static int hp(int stage){int l=limit(stage,1,MAX_STAGE);return l<=30?HP[l-1]:(int)Math.round(472*Math.pow(1.075,l-30));}
    static int count(int stage){int old=stage<=30?COUNT[Math.max(1,stage)-1]:Math.min(70,22+(int)(Math.min(stage,150)*.55));return Math.min(180,old*3);}
    static int batch(int stage,int mode){return Math.min(7,3+Math.min(3,Math.max(0,stage-1)/12)+(mode==HARD||mode==NIGHTMARE||mode==CHALLENGE?1:0));}
    static int opening(int stage){return Math.min(12,6+Math.max(0,stage-1)/8);}
    static float spawnInterval(int stage){return Math.max(.55f,1.15f-Math.min(stage,80)*.007f);}
    static int lanes(int power){return power>=80?11:power>=50?9:power>=25?7:power>=10?5:3;}
    static double endlessScale(int stage){return stage<=MAX_STAGE?1:1+2*Math.log1p((stage-MAX_STAGE)/50.0);}
    static int seconds(int stage){return stage<=30?SECONDS[Math.max(1,stage)-1]:stage%5==0?130:100;}
    static int gold(int stage){return stage<=30?GOLD[Math.max(1,stage)-1]:(int)Math.round(3500*Math.pow(1.065,limit(stage,30,MAX_STAGE)-30)*(stage%5==0?1.4:1));}
    static int cost(int lv){return (int)Math.min(100000000,Math.round(40*Math.pow(1.135,limit(lv,1,MAX_UPGRADE)-1))*(lv%10==9?4:1));}
    static int damage(int lv){return (int)Math.round(10*Math.pow(1.075,limit(lv,1,MAX_UPGRADE)-1)*(1+.20*((lv-1)/10)));}
    static float fireRate(int lv){return (float)(5*Math.pow(1+.025*(limit(lv,1,MAX_UPGRADE)-1),.82));}
    static int unlock(int w){return w>=0&&w<UNLOCK.length?UNLOCK[w]:MAX_STAGE+1;}
    static double difficulty(int mode){return mode==HARD?1.18:mode==NIGHTMARE?1.38:1;}
    static int reward(int stage,boolean win,int killsGold,int mode){return (int)Math.min(Integer.MAX_VALUE,Math.max(0L,killsGold)+(win?(long)(gold(stage)*difficulty(mode)):0));}
    static int rarity(int roll,int misses){if(misses>=29)return 3;int r=limit(roll,0,99);return r==0?4:r<5?3:r<17?2:r<45?1:0;}
    static int rarityBonus(int rarity){return new int[]{5,10,18,30,45}[limit(rarity,0,4)];}
    static final String[] RARITY={"普通","稀有","史诗","传奇","神话"};
}
