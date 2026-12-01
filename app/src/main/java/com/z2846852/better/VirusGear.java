package com.z2846852.better;

/** Three independently equipped slots, three deterministic sets, five quality tiers.
 * A saved inventory cell contains the best owned quality, -1 means not owned. */
final class VirusGear {
    static final String[] SLOTS={"炮管","引擎","装甲"}, SETS={"烈焰","极光","堡垒"};
    static final String[] AFFIX={"暴击 / 火力","射速 / 副炮冷却","护盾 / 技能"};
    static final String[] EVOLUTIONS={"无联动","熔岩弹幕","极光风暴","聚变奇点","自动防御"};
    static int index(int slot,int set){return slot*3+set;}
    static int quality(int q){return VirusBalance.limit(q,0,4);}
    static int value(int q){return new int[]{3,5,8,12,17}[quality(q)];}
    static final class Stats {
        int damage,crit,rate,cooldown,shield,skills,life,flame,aurora,fortress;
        String sets(){return (flame>=2?"烈焰"+flame+"件 ":"")+(aurora>=2?"极光"+aurora+"件 ":"")+(fortress>=2?"堡垒"+fortress+"件 ":"");}
    }
    static Stats stats(int[] owned,int[] equip){
        Stats s=new Stats();
        for(int slot=0;slot<3;slot++){
            int set=equip[slot];if(set<0||set>2)continue;
            int q=owned[index(slot,set)];if(q<0)continue;int v=value(q);
            if(slot==0){s.damage+=v;s.crit+=v;}
            if(slot==1){s.rate+=v;s.cooldown+=v;}
            if(slot==2){s.shield+=q>=2?1:0;s.life+=v;}
            if(set==0){s.flame++;s.damage+=v;}
            if(set==1){s.aurora++;s.cooldown+=v;}
            if(set==2){s.fortress++;s.life+=v;}
        }
        if(s.flame>=2)s.crit+=15;if(s.flame==3)s.damage+=25;
        if(s.aurora>=2)s.rate+=15;if(s.aurora==3)s.cooldown+=20;
        if(s.fortress>=2)s.shield++;if(s.fortress==3)s.skills+=2;
        return s;
    }
    static int evolution(int a,int b,int la,int lb){
        if(la<20||lb<20||a==0||b==0)return 0;
        int x=Math.min(a,b),y=Math.max(a,b);
        if(x==1&&y==7)return 1;if(x==4&&y==6)return 2;
        if(x==3&&y==5)return 3;if(x==8&&y==9)return 4;return 0;
    }
}
