package com.z2846852.better;

import android.content.Context;
import android.content.SharedPreferences;

/** Reset never clears a legacy save. Each mode has its own optional fresh slot. */
final class VirusSlots {
    private final SharedPreferences original,fresh;
    private static final String ACTIVE="freshSlotActive";
    private static final String[] OPTIONS={"sound","soundVolume","haptics","rasterPack","shipSkin","randomRewards","assist","lessMotion","reserveChoice"};
    VirusSlots(Context context,boolean sandbox){
        String name=sandbox?"virus_sandbox_rebuild_v1":"virus_campaign_rebuild_v1";
        original=context.getSharedPreferences(name,Context.MODE_PRIVATE);
        fresh=context.getSharedPreferences(name+"_fresh",Context.MODE_PRIVATE);
    }
    VirusSlots(SharedPreferences original,SharedPreferences fresh){this.original=original;this.fresh=fresh;}
    boolean hasFresh(){return fresh.contains("level");}
    boolean usingFresh(){return original.getBoolean(ACTIVE,false)&&hasFresh();}
    VirusProfile read(boolean sandbox){return usingFresh()?new VirusProfile(fresh,false):new VirusProfile(original,sandbox);}
    boolean reset(){
        boolean wasFresh=usingFresh();
        java.util.Map<String,?> oldFresh=fresh.getAll();
        java.util.Map<String,?> keep=wasFresh?oldFresh:original.getAll();
        // Never touch the other save unless changing the active pointer has succeeded.
        // An interrupted reset may select the previous fresh save but cannot wipe it.
        if(!wasFresh&&!activate(true)){
            activate(false); // SharedPreferences may update memory even when disk commit fails.
            return false;
        }
        SharedPreferences.Editor e=fresh.edit().clear().putInt("level",1);
        for(String key:OPTIONS){
            Object value=keep.get(key);
            if(value instanceof Integer)e.putInt(key,(Integer)value);
            else if(value instanceof Boolean)e.putBoolean(key,(Boolean)value);
        }
        if(e.commit())return true;
        // A failed write may still have changed the in-memory snapshot. Restore it.
        SharedPreferences.Editor rollback=fresh.edit().clear();
        for(java.util.Map.Entry<String,?> entry:oldFresh.entrySet())restoreValue(rollback,entry.getKey(),entry.getValue());
        rollback.commit();
        if(!wasFresh)activate(false);
        return false;
    }
    @SuppressWarnings("unchecked")
    private static void restoreValue(SharedPreferences.Editor e,String key,Object value){
        if(value instanceof Boolean)e.putBoolean(key,(Boolean)value);
        else if(value instanceof Float)e.putFloat(key,(Float)value);
        else if(value instanceof Long)e.putLong(key,(Long)value);
        else if(value instanceof Integer)e.putInt(key,(Integer)value);
        else if(value instanceof String)e.putString(key,(String)value);
        else if(value instanceof java.util.Set)e.putStringSet(key,(java.util.Set<String>)value);
    }
    boolean activate(boolean active){return original.edit().putBoolean(ACTIVE,active).commit();}
}
