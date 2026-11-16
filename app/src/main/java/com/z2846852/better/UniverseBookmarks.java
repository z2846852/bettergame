package com.z2846852.better;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;

/** Stable, serializable identities for the procedural universe.
 *  A favorite persists independently of which LOD shell is currently drawn.
 */
public final class UniverseBookmarks {
    private final LinkedHashSet<String> items=new LinkedHashSet<>();
    public static String key(long level,int index){
        if(index<0||index>1000000)throw new IllegalArgumentException("index");
        return level+":"+index;
    }
    public static long level(String key){
        return Long.parseLong(key.substring(0,key.indexOf(':')));
    }
    public static int index(String key){
        return Integer.parseInt(key.substring(key.indexOf(':')+1));
    }
    public boolean toggle(long level,int index){
        String k=key(level,index);
        if(items.remove(k))return false;
        if(items.size()>=256)throw new IllegalStateException("Favorites limit reached");
        items.add(k);return true;
    }
    public boolean contains(long level,int index){return items.contains(key(level,index));}
    public int count(){return items.size();}
    public ArrayList<String> list(){return new ArrayList<>(items);}
    public String serialize(){
        StringBuilder out=new StringBuilder();
        for(String item:items){if(out.length()>0)out.append(',');out.append(item);}
        return out.toString();
    }
    public static UniverseBookmarks parse(String encoded){
        UniverseBookmarks b=new UniverseBookmarks();
        if(encoded==null||encoded.isEmpty())return b;
        for(String item:encoded.split(",")){
            try{
                long level=level(item);int index=index(item);
                if(index>=0 && index<=1000000 && b.items.size()<256)
                    b.items.add(key(level,index));
            }catch(RuntimeException ignored){}
        }
        return b;
    }
}
