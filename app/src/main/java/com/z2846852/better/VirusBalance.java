package com.z2846852.better;

/** Original balance v5; values are design targets, not extracted commercial data. */
final class VirusBalance {
    static final int VERSION=5,MAX_STAGE=150,MAX_UPGRADE=100;
    static final int NORMAL=0,HARD=1,NIGHTMARE=2,ENDLESS=3,CHALLENGE=4;
    static final String[] MODES={"普通","困难","噩梦","无尽","极限挑战"};
    static final String[] WEAPONS={"空槽","散射炮","追踪导弹","贯穿激光","电弧","黑洞","冰冻炮","裂变炮","炮台","环绕飞刀"};
    static final int[] UNLOCK={1,2,4,7,10,13,16,19,23,27};
    static final int[] HP={18,20,22,25,28,31,35,39,44,49,55,62,69,78,87,98,109,122,137,153,171,192,215,240,269,301,337,377,422,472};
    static final int[] COUNT={8,10,11,12,9,14,14,16,17,14,20,21,22,24,18,25,27,28,30,22,32,33,35,37,27,39,41,43,45,32};
    static final int[] SECONDS={35,40,45,50,65,55,55,60,60,75,65,70,70,75,85,75,80,80,85,95,90,90,95,95,110,100,105,105,110,135};
    static final int[] GOLD={80,110,140,170,250,220,260,300,340,500,440,500,560,620,850,750,820,900,980,1300,1150,1250,1360,1480,2000,1750,1900,2100,2300,3500};
    static int limit(int n,int lo,int hi){return Math.max(lo,Math.min(hi,n));}
    // Five-stage sectors: four formations, then a signature boss.
    static final int FAN=0,PINCER=1,RUSH=2,FISSION=3,FORT=4,ORBIT=5;
    private static final int[][] ROUTES={{FAN,PINCER,RUSH,FISSION},{FISSION,FAN,RUSH,FORT},
        {ORBIT,FISSION,FORT,PINCER},{RUSH,FAN,FORT,FISSION},{ORBIT,PINCER,FAN,RUSH},{FORT,ORBIT,FISSION,PINCER}};
    private static final String[] SECTORS={"晨曦","极光","靛海","熔火","幽影","虹桥","天穹","幻镜",
        "云庭","雪线","海渊","日冕","烬光","星环","暮色","紫电",
        "春汐","云顶","光井","灼风","冥河","深空","寒星","雷池","永夜","黑潮","彗尾","银湾","远日","终焉"};
    private static final String[] FORMS={"花雨","双翼","流星","裂隙","壁垒","漩涡"};
    private static final String[] TIPS={"沿扇面扫射，打橙核引爆周围","双翼向中间交汇，边退边打","抢先截住两侧的高速尖兵",
        "先打大球，横扫裂变的小球","集中破甲，给自己留出通道","先清支援，打断回复和增援"};
    static int route(int level){int i=Math.max(level,1)-1;return i%5==4?PINCER:ROUTES[i/5%ROUTES.length][i%5];}
    static String title(int level){
        int sector=(Math.max(level,1)-1)/5;
        return SECTORS[sector%SECTORS.length]+(level%5==0?VirusBoss.NAMES[VirusBoss.kind(level)]:FORMS[route(level)]);
    }
    static String hint(int level){return hint(level,NORMAL);}
    static String hint(int level,int mode){
        if(mode==NORMAL)return VirusCampaign.lesson(level);
        if(level==1)return "按住拖动，横扫成片的病毒";
        if(level==2)return "拖动追击，漏网病毒会再入场";
        if(level==3)return "红圈锁定时横移，躲开脉冲";
        return level%5==0?VirusBoss.TIPS[VirusBoss.kind(level)]:TIPS[route(level)];
    }
    // Authoring curve, calibrated against clear rewards, never a player's upgrade or ad history.
    static int hp(int stage){
        int l=limit(stage,1,MAX_STAGE);
        if(l<=30)return HP[l-1];
        return (int)Math.round(472*Math.pow(1.066,Math.min(l-30,30))*Math.pow(1.049,Math.max(0,l-60)));
    }
    static int pressure(int stage,int mode){
        int slots=stage==1?10:14+Math.min(22,Math.max(0,stage)/5);
        return slots+(mode==HARD?5:mode==NIGHTMARE||mode==CHALLENGE?10:0);
    }
    static float interval(int level,int wave,int mode){
        float beat=level==1?1.38f:1.20f-.0038f*Math.min(level,100);
        if(wave==2)beat*=1.12f;
        if(wave==3)beat*=.83f;
        if(route(level)==RUSH)beat*=.91f;
        return beat*(mode==NIGHTMARE?.88f:mode==HARD?.94f:mode==NORMAL?(level<=5?1.17f:1.08f):1);
    }
    static int count(int stage){int old=stage<=30?COUNT[Math.max(1,stage)-1]:Math.min(70,22+(int)(Math.min(stage,150)*.55));return Math.min(180,old*3);}
    static int batch(int stage,int mode){return Math.min(7,3+Math.min(3,Math.max(0,stage-1)/12)+(mode==HARD||mode==NIGHTMARE||mode==CHALLENGE?1:0));}
    static int opening(int stage,int mode){
        if(mode==NORMAL&&stage<=5)return stage<=2?3:4;
        return Math.min(mode==NORMAL?10:12,6+Math.max(0,stage-1)/8);
    }
    // Ordinary campaign: an actual safe start and predictable pauses, not a slower input clock.
    static float launchDelay(int stage,int mode){return mode==NORMAL?(stage==1?2.5f:stage<=5?2f:1.35f):.1f;}
    static float waveBreath(int stage,int mode){return mode==NORMAL?(stage<=5?1.55f:1.1f):.72f;}
    static float fallSpeed(int stage,int mode){return mode==NORMAL?(stage<=2?.82f:stage<=5?.88f:.95f):1f;}
    static float firstPulse(int stage,int mode){return mode==NORMAL?(stage<=5?7.8f:5.4f):3.3f;}
    static float pulseLead(int stage,int mode){
        boolean hard=mode==HARD||mode==NIGHTMARE;
        return stage<=5?(mode==NORMAL?1.84f:1.65f):hard?1.1f:mode==NORMAL?1.60f:1.45f;
    }
    static int lanes(int power){return power>=80?11:power>=50?9:power>=25?7:power>=10?5:3;}
    static double endlessScale(int stage){return stage<=MAX_STAGE?1:1+2*Math.log1p((stage-MAX_STAGE)/50.0);}
    static int seconds(int stage){return stage<=30?SECONDS[Math.max(1,stage)-1]:stage%5==0?130:100;}
    static int gold(int stage){return stage<=30?GOLD[Math.max(1,stage)-1]:(int)Math.round(3500*Math.pow(1.065,limit(stage,30,MAX_STAGE)-30)*(stage%5==0?1.4:1));}
    static int cost(int lv){return (int)Math.min(100000000,Math.round(40*Math.pow(1.135,limit(lv,1,MAX_UPGRADE)-1))*(lv%10==9?4:1));}
    static int damage(int lv){return (int)Math.round(10*Math.pow(1.075,limit(lv,1,MAX_UPGRADE)-1)*(1+.20*((lv-1)/10)));}
    static int mainDamage(int level){return Math.max(limit(level,1,100)+6,Math.round(damage(level)*.70f));}
    static float fireRate(int lv){return (float)(5*Math.pow(1+.025*(limit(lv,1,MAX_UPGRADE)-1),.82));}
    static int unlock(int w){return w>=0&&w<UNLOCK.length?UNLOCK[w]:MAX_STAGE+1;}
    static double difficulty(int mode){return mode==HARD?1.18:mode==NIGHTMARE?1.38:1;}
    static int reward(int stage,boolean win,int killsGold,int mode){return (int)Math.min(Integer.MAX_VALUE,Math.max(0L,killsGold)+(win?(long)(gold(stage)*difficulty(mode)):0));}
    static int rarity(int roll,int misses){if(misses>=29)return 3;int r=limit(roll,0,99);return r==0?4:r<5?3:r<17?2:r<45?1:0;}
    static int rarityBonus(int rarity){return new int[]{5,10,18,30,45}[limit(rarity,0,4)];}
    static final String[] RARITY={"普通","稀有","史诗","传奇","神话"};
}
