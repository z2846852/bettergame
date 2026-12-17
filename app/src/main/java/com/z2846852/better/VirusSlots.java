package com.z2846852.better;

import android.content.Context;
import android.content.SharedPreferences;

/** Reset never clears a legacy save. Each mode has its own optional fresh slot. */
final class VirusSlots {
    private final SharedPreferences original,fresh;
    private static final String ACTIVE="freshSlotActive";
    private static final String[] OPTIONS={"sound","soundVolume","haptics","rasterPack","shipSkin","randomRewards","assist","lessMotion"};
    VirusSlots(Context context,boolean sandbox){
        String name=sandbox?"virus_sandbox_v2":"virus_campaign_v1";
        original=context.getSharedPreferences(name,Context.MODE_PRIVATE);
        fresh=context.getSharedPreferences(name+"_fresh",Context.MODE_PRIVATE);
    }
    VirusSlots(SharedPreferences original,SharedPreferences fresh){this.original=original;this.fresh=fresh;}
    boolean hasFresh(){return fresh.contains("level");}
    boolean usingFresh(){return original.getBoolean(ACTIVE,false);}
    VirusProfile read(boolean sandbox){return usingFresh()?new VirusProfile(fresh,false):new VirusProfile(original,sandbox);}
    boolean reset(){
        SharedPreferences from=usingFresh()?fresh:original;
        SharedPreferences.Editor e=fresh.edit().clear().putInt("level",1);
        java.util.Map<String,?> keep=from.getAll();
        for(String key:OPTIONS){
            Object value=keep.get(key);
            if(value instanceof Integer)e.putInt(key,(Integer)value);
            else if(value instanceof Boolean)e.putBoolean(key,(Boolean)value);
        }
        return e.commit()&&activate(true);
    }
    boolean activate(boolean active){return original.edit().putBoolean(ACTIVE,active).commit();}
}
