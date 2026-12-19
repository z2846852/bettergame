package com.z2846852.better;

/** Authored ordinary encounters. These are formations and priorities, not HP multipliers. */
final class VirusCampaign {
    static final int FAN=0, PINCER=1, RUSH=2, FISSION=3, FORT=4, ORBIT=5,
            GATE=6, CONVOY=7, BRAID=8, COMETS=9, GUARD=10, BLOOM=11;
    private static final String[] NAMES={"扇形花雨","双翼夹击","尖兵速袭","裂变长列","重甲壁垒","支援回环",
            "错位通道","护送阵列","交错蛇阵","彗星接力","盾护核心","爆核星群"};
    private static final String[] HINTS={"横扫扇面两侧","别在中线等双翼合拢","先打落靠前的尖兵","大球会分裂，给侧翼留空",
            "从空侧绕过重甲","先截支援，别让敌群回血","沿留白走，出口随队列换侧",
            "前后两排，绕开领队截后援","看清哪一股先拐弯","短冲刺之间有喘息",
            "先绕护卫再截核心","先打橙核，连带击破周围"};
    private static final String[] LESSONS={
            "拖动扫两侧，主炮自动开火","散射炮帮你接住分裂小球","红圈先锁定，横移就能避开",
            "先截尖兵，再横扫裂变群","看蓄力方向，躲开第一冲",
            "橙核爆开能连带击破邻敌","从留白走，再转身截阵","先清前列，别被双翼夹住","双线先看前后再选目标","首领重铸盾时集中输出",
            "绕开领队，先截回复单位","大裂变会分出更多小球","盾护队中留着一条通道","两翼交错，别只盯中线","先留后手处理首领幼体",
            "别两边追，先拆一条队列","橙核与裂变，优先打橙核","冲刺短而密，看清空档","绕重甲打后排支援","扇形弹幕从首领方向展开",
            "先打召唤单位，少一轮增援","弯曲的两路不是同时抵达","重甲挡路，橙核能清出缺口","冲刺后留有一拍休息","毒圈会扩大，提前拉开",
            "两排动线交叠，先拆支援","尖兵逼位，裂变逼你换线","留白在外侧，别贴着重甲","橙核旁的护卫可一起击破","被牵引时先稳住机体"
    };

    // Four ordinary missions plus a boss in each sector. Later sectors combine the
    // same observable rules in new orders, without replacing the user's map/save.
    private static final int[][] FIRST={
            {FAN,PINCER,FAN}, {PINCER,FISSION,GATE}, {RUSH,GATE,PINCER}, {FISSION,BRAID,RUSH}, {GATE,PINCER,FORT},
            {FAN,BLOOM,FISSION}, {GATE,FAN,BRAID}, {RUSH,PINCER,COMETS}, {CONVOY,FORT,GATE}, {FORT,GATE,FORT},
            {ORBIT,CONVOY,PINCER}, {FISSION,BRAID,BLOOM}, {GUARD,GATE,FORT}, {BRAID,PINCER,ORBIT}, {CONVOY,ORBIT,FISSION},
            {CONVOY,GATE,GUARD}, {BLOOM,FISSION,CONVOY}, {COMETS,RUSH,BRAID}, {FORT,ORBIT,GUARD}, {PINCER,COMETS,CONVOY},
            {ORBIT,GUARD,CONVOY}, {BRAID,GATE,ORBIT}, {FORT,BLOOM,GUARD}, {COMETS,CONVOY,RUSH}, {BLOOM,ORBIT,GATE},
            {CONVOY,BRAID,GUARD}, {COMETS,FISSION,BRAID}, {FORT,GATE,CONVOY}, {BLOOM,GUARD,ORBIT}, {BRAID,FORT,COMETS}
    };
    // Each 30-mission arc (six five-mission sectors) changes what mastery
    // means. Rows are entry / adaptation / closing wave, not random pools.
    private static final int[][][] REMIX={
            // 31–60: read paired routes and swap sides before the exits close.
            {{GATE,PINCER,FAN,BRAID,CONVOY,COMETS},
             {BRAID,GATE,CONVOY,RUSH,FISSION,BLOOM},
             {PINCER,COMETS,FORT,GATE,CONVOY,GUARD}},
            // 61–90: read the screen through armour and pick the right support.
            {{CONVOY,ORBIT,FORT,GATE,GUARD,CONVOY},
             {GUARD,GATE,BRAID,ORBIT,BLOOM,CONVOY},
             {BLOOM,FORT,GUARD,CONVOY,PINCER,ORBIT}},
            // 91–120: alternate close bursts and outward break windows.
            {{BLOOM,COMETS,RUSH,BRAID,FISSION,FAN},
             {FISSION,BRAID,BLOOM,CONVOY,COMETS,GATE},
             {COMETS,BLOOM,RUSH,FORT,BRAID,GUARD}},
            // 121–150: read three different plans before meeting the boss.
            {{FORT,ORBIT,COMETS,PINCER,GUARD,GATE},
             {BLOOM,CONVOY,RUSH,BRAID,BLOOM,FISSION},
             {ORBIT,COMETS,FORT,GATE,BRAID,GUARD}}
    };

    static int formation(int level,int wave) {
        int i=Math.max(1,Math.min(VirusBalance.MAX_STAGE,level))-1;
        int w=Math.max(1,Math.min(3,wave))-1;
        if(i<FIRST.length)return FIRST[i][w];
        int arc=(i-30)/30, sector=(i-30)%30/5, mission=i%5;
        int pos=(sector+mission*(w+1)+arc*(mission%2)+3*w)%6;
        int result=REMIX[arc][w][pos];
        if(arc==3&&w>0){
            // Pick the next curated entry if a finale would repeat the same wave.
            int first=formation(level,1), second=w==2?formation(level,2):-1;
            for(int k=0;k<6&&(result==first||result==second);k++)result=REMIX[arc][w][(++pos)%6];
        }
        return result;
    }
    static String waveName(int level,int wave) {return NAMES[formation(level,wave)];}
    static String waveHint(int level,int wave) {
        int f=formation(level,wave);
        if(f==CONVOY&&level>=11||f==GUARD&&level>=13)return "先拆后援，护卫会减速";
        return HINTS[f];
    }
    static String lesson(int level) {
        if(level>0&&level<=LESSONS.length)return LESSONS[level-1];
        return level%5==0?VirusBoss.TIPS[VirusBoss.kind(level)]:waveHint(level,1);
    }
    static float beat(int level,int pattern,int row) {
        if(level==1)return 1f;
        switch(pattern){
            // Short pairs rather than an uninterrupted hose. Row is relative to stage.
            case COMETS:return row%2==0?.77f:1.28f;
            case CONVOY:return row%2==0?.93f:1.15f;
            case BRAID:return row%2==0?.90f:1.13f;
            case RUSH:return .94f;
            case FORT:case GUARD:return 1.13f;
            default:return 1f;
        }
    }
    static int role(int stage,int pattern,int col,int row,int n,int ordinal) {
        if(stage==1)return ordinal%6==4?VirusModel.SPLIT:VirusModel.BASIC;
        boolean lead=col==0, rear=col==n-1&&!lead;
        switch(pattern){
            case RUSH:case COMETS:
                if(lead&&stage>=3)return VirusModel.FAST;
                break;
            case FISSION:
                if(lead)return VirusModel.SPLIT;
                break;
            case BRAID:
                if(lead)return row%2==0||stage<6?VirusModel.SPLIT:VirusModel.FAST;
                break;
            case FORT:case GUARD:
                if(lead&&stage>=5)return stage>=13&&(pattern==GUARD||row%2==1)?VirusModel.SHIELD:VirusModel.HEAVY;
                if(pattern==GUARD&&rear&&stage>=13)return stage>=21&&row%3==0?VirusModel.SUMMONER:VirusModel.HEALER;
                break;
            case ORBIT:case CONVOY:
                if(pattern==CONVOY&&lead&&stage>=9)return VirusModel.HEAVY;
                if((lead&&pattern==ORBIT||rear&&pattern==CONVOY)&&stage>=11)
                    return stage>=21&&row%2==1?VirusModel.SUMMONER:VirusModel.HEALER;
                break;
            case FAN:case BLOOM:
                if(lead&&stage>=6)return VirusModel.EXPLOSIVE;
                if(pattern==BLOOM&&rear&&stage>=12&&row%3==2)return VirusModel.SPLIT;
                break;
            case PINCER:
                if(lead&&stage>=3)return row%2==0?VirusModel.SPLIT:VirusModel.FAST;
                break;
            default:break;
        }
        // Compositions revolve around one recognisable priority rather than random
        // overlays. Intro stages never spawn support, armour or orange cores.
        if(stage>=3&&pattern!=FORT&&pattern!=GUARD&&ordinal%7==2)return VirusModel.FAST;
        return ordinal%5==1?VirusModel.SPLIT:VirusModel.BASIC;
    }
}
