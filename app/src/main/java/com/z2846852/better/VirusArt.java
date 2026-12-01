package com.z2846852.better;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
final class VirusArt {
 static final String[] SHIPS={"苍蓝","赤焰","星云"};
 static final int[] SHIP={R.drawable.virus_ship_azure,R.drawable.virus_ship_ember,R.drawable.virus_ship_nova};
 static final int[] WEAPON={R.drawable.virus_weapon_main,R.drawable.virus_weapon_spread,R.drawable.virus_weapon_missile,R.drawable.virus_weapon_laser,R.drawable.virus_weapon_chain,R.drawable.virus_weapon_gravity,R.drawable.virus_weapon_frost,R.drawable.virus_weapon_fission,R.drawable.virus_weapon_turret,R.drawable.virus_weapon_blade};
 static final int[] ENEMY={R.drawable.virus_enemy_basic,R.drawable.virus_enemy_fast,R.drawable.virus_enemy_heavy,R.drawable.virus_enemy_split,R.drawable.virus_enemy_healer,R.drawable.virus_enemy_shield,R.drawable.virus_enemy_explosive,R.drawable.virus_enemy_basic,R.drawable.virus_enemy_summoner};
 static final int[] BOSS={R.drawable.virus_boss_rush,R.drawable.virus_boss_iron,R.drawable.virus_boss_hive,R.drawable.virus_boss_fission,R.drawable.virus_boss_plague,R.drawable.virus_boss_gravity,R.drawable.virus_boss_regen,R.drawable.virus_boss_mirror};
 private final Bitmap[] enemies,bosses,ships,weapons;
 final Bitmap background;
 private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
 private final RectF dst=new RectF();
 VirusArt(Context c){enemies=load(c,ENEMY,128);bosses=load(c,BOSS,192);ships=load(c,SHIP,128);weapons=load(c,WEAPON,96);background=bitmap(c,R.drawable.virus_backdrop,512);}
 static Bitmap[] load(Context c,int[] ids,int size){Bitmap[] b=new Bitmap[ids.length];for(int i=0;i<ids.length;i++)b[i]=bitmap(c,ids[i],size);return b;}
 static Bitmap bitmap(Context c,int id,int size){Drawable drawable=c.getDrawable(id);Bitmap b=Bitmap.createBitmap(size,size,Bitmap.Config.ARGB_8888);drawable.setBounds(0,0,size,size);drawable.draw(new Canvas(b));return b;}
 Bitmap enemy(VirusModel.Virus v){return v.type==VirusModel.BOSS?bosses[v.bossKind]:enemies[v.type];}
 Bitmap ship(int i){return ships[Math.max(0,Math.min(ships.length-1,i))];}
 Bitmap weapon(int i){return weapons[Math.max(0,Math.min(weapons.length-1,i))];}
 void draw(Canvas c,Bitmap b,float x,float y,float w,float h){dst.set(x-w/2,y-h/2,x+w/2,y+h/2);c.drawBitmap(b,null,dst,paint);}
 void rotated(Canvas c,Bitmap b,float x,float y,float w,float h,float angle){c.save();c.rotate(angle,x,y);draw(c,b,x,y,w,h);c.restore();}
}
