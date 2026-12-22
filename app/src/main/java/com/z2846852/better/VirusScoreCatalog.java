package com.z2846852.better;

/** Bundled asset IDs are stable and independent of save slots, visual pack and accessibility settings. */
final class VirusScoreCatalog {
    private static final String[] SECTOR={"sector_01.ogg","sector_02.ogg","sector_03.ogg",
            "sector_04.ogg","sector_05.ogg"};
    private static final String[] BOSS={"boss_01.ogg","boss_02.ogg","boss_03.ogg","boss_04.ogg",
            "boss_05.ogg","boss_06.ogg","boss_07.ogg","boss_08.ogg"};
    // The composer starts a new arrangement section every eight bars.
    private static final int[] SECTOR_BPM={108,137,156,113,122};
    private static final int[] SECTOR_BEATS={4,4,6,4,4};
    static final String ROOT="virus/campaign/audio/";
    static final int DEFAULT_VOLUME=42;
    static final float DUCK=.29f, CEILING=.51f;
    private VirusScoreCatalog(){}
    static String sector(int n){return SECTOR[Math.floorMod(n,SECTOR.length)];}
    static String boss(int n){return BOSS[Math.floorMod(n,BOSS.length)];}
    private static final int[] BOSS_BPM={149,119,174,136,168,105,115,143};
    private static final int[] BOSS_METER={4,5,6,7,6,4,4,4};
    static int sectorTempo(int chapter){return SECTOR_BPM[Math.floorMod(chapter,SECTOR_BPM.length)];}
    static int sectorMeter(int chapter){return SECTOR_BEATS[Math.floorMod(chapter,SECTOR_BEATS.length)];}
    static int bossTempo(int kind){return BOSS_BPM[Math.floorMod(kind,BOSS_BPM.length)];}
    static int bossMeter(int kind){return BOSS_METER[Math.floorMod(kind,BOSS_METER.length)];}
    static int sectorEntryMs(int chapter,int stage){
        int sector=Math.floorMod(chapter,SECTOR.length);
        int part=(Math.max(1,stage)-1)%5;
        return Math.round(part*8*SECTOR_BEATS[sector]*60000f/SECTOR_BPM[sector]);
    }
    static float gain(int percent,boolean ducked){
        return Math.max(0,Math.min(100,percent))*.01f*CEILING*(ducked?DUCK:1f);
    }
}
