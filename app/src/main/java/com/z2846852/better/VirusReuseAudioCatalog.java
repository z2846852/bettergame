package com.z2846852.better;

/** Offline combat score/cue routes. IDs are presentation only, never persisted in a save. */
final class VirusReuseAudioCatalog {
    private static final String ROOT="virus/reuse/audio/";
    static final int CUE_VARIANTS=3;
    private static final String[] GROUPS={"shot","hit","pop","split","crit","shield","dodge","break",
            "wave","reward","spread","missile","laser","chain","gravity","frost","fission","turret","blade"};
    private static final String[][] SECTORS={
            {"sector_01_a.ogg","sector_01_b.ogg","sector_01_c.ogg"},
            {"sector_02_a.ogg","sector_02_b.ogg","sector_02_c.ogg"},
            {"sector_03_a.ogg","sector_03_b.ogg","sector_03_c.ogg"},
            {"sector_04_a.ogg","sector_04_b.ogg","sector_04_c.ogg"},
            {"sector_05_a.ogg","sector_05_b.ogg","sector_05_c.ogg"}};
    // These are the authored bar clocks in make_virus_reuse_audio.py.
    private static final int[][] BPM={{124,131,116},{148,155,140},{164,171,156},{121,128,113},{139,146,131}};
    private static final int[] METER={4,4,6,4,4};
    private static final int[] BOSS_BPM={148,126,158,132,145,137,151,129};
    private static final int[] BOSS_METER={4,4,4,4,4,6,4,4};
    private static final String[] BOSSES={"boss_01.ogg","boss_02.ogg","boss_03.ogg","boss_04.ogg",
            "boss_05.ogg","boss_06.ogg","boss_07.ogg","boss_08.ogg"};

    private VirusReuseAudioCatalog(){}
    static String sector(int chapter,int stage){
        int index=Math.max(1,stage)-1;
        return ROOT+SECTORS[Math.floorMod(chapter,SECTORS.length)][arrangement(index)];
    }
    private static int arrangement(int index){return (index%5+index/25)%CUE_VARIANTS;}
    static int sectorTempo(int chapter,int stage){
        return BPM[Math.floorMod(chapter,BPM.length)][arrangement(Math.max(1,stage)-1)];
    }
    static int sectorMeter(int chapter){return METER[Math.floorMod(chapter,METER.length)];}
    static int bossTempo(int kind){return BOSS_BPM[Math.floorMod(kind,BOSS_BPM.length)];}
    static int bossMeter(int kind){return BOSS_METER[Math.floorMod(kind,BOSS_METER.length)];}
    static int sectorEntryMs(int chapter,int stage){
        int index=Math.max(1,stage)-1;
        int n=Math.floorMod(chapter,SECTORS.length);
        // Fights can finish before a whole composition. Walk through the later
        // eight-bar sections when returning to the route; no save-state change.
        int bar=((index/25+(index%5)/3*2)%6)*8;
        return barsMs(bar,METER[n],BPM[n][arrangement(index)]);
    }
    static int bossEntryMs(int kind,int stage){
        int cycle=(Math.max(1,stage)-1)/40;
        if(cycle%2!=0)return 0; // the original mix uses its original entry.
        int n=Math.floorMod(kind,BOSSES.length);
        return barsMs((cycle/2%2)*24,BOSS_METER[n],BOSS_BPM[n]);
    }
    private static int barsMs(int bars,int beats,int bpm){return Math.round(bars*beats*60000f/bpm);}

    /** New encounter mix and previous challenger mix both recur; first run is the new mix. */
    static String boss(int kind,int stage,String legacy){
        int cycle=(Math.max(1,stage)-1)/40;
        return cycle%2==0?ROOT+BOSSES[Math.floorMod(kind,BOSSES.length)]:legacy;
    }

    static int cueCount(){return GROUPS.length*CUE_VARIANTS;}
    static String cue(int index){
        return ROOT+GROUPS[index/CUE_VARIANTS]+"_"+(index%CUE_VARIANTS+1)+".wav";
    }
    static int cueIndex(int group,int sequence,int sector){
        return group*CUE_VARIANTS+Math.floorMod(sequence+sector,CUE_VARIANTS);
    }
}

