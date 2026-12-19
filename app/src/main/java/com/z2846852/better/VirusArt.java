package com.z2846852.better;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
final class VirusArt {
 static final int ARES=3;
 static final String[] SHIPS={"苍蓝","赤焰","星云","ARES"};
 static int skinIndex(int i){return Math.max(0,Math.min(SHIPS.length-1,i));}
 static String shipAsset(int skin){return skin==ARES?"ares_ship.png":"ship_"+skin+".png";}
 static final int[] SHIP={R.drawable.virus_ship_azure,R.drawable.virus_ship_ember,R.drawable.virus_ship_nova};
 static final int[] PACK_SHIP=new int[]{R.drawable.virus_pack_ship_blue,R.drawable.virus_pack_ship_red,R.drawable.virus_pack_ship_green};
 static final int[] WEAPON={R.drawable.virus_weapon_main,R.drawable.virus_weapon_spread,R.drawable.virus_weapon_missile,R.drawable.virus_weapon_laser,R.drawable.virus_weapon_chain,R.drawable.virus_weapon_gravity,R.drawable.virus_weapon_frost,R.drawable.virus_weapon_fission,R.drawable.virus_weapon_turret,R.drawable.virus_weapon_blade};
 static final int[] ENEMY={R.drawable.virus_enemy_basic,R.drawable.virus_enemy_fast,R.drawable.virus_enemy_heavy,R.drawable.virus_enemy_split,R.drawable.virus_enemy_healer,R.drawable.virus_enemy_shield,R.drawable.virus_enemy_explosive,R.drawable.virus_enemy_basic,R.drawable.virus_enemy_summoner};
 static final int[] BOSS={R.drawable.virus_boss_rush,R.drawable.virus_boss_iron,R.drawable.virus_boss_hive,R.drawable.virus_boss_fission,R.drawable.virus_boss_plague,R.drawable.virus_boss_gravity,R.drawable.virus_boss_regen,R.drawable.virus_boss_mirror};
 static final int[] FX={R.drawable.virus_fx_blast,R.drawable.virus_fx_ring,R.drawable.virus_fx_star,R.drawable.virus_fx_muzzle,R.drawable.virus_fx_arc,R.drawable.virus_fx_gravity,R.drawable.virus_fx_frost,R.drawable.virus_fx_fire,R.drawable.virus_fx_shield,R.drawable.virus_fx_entry,R.drawable.virus_fx_wing,R.drawable.virus_fx_combo};
 static final int[] PROJECTILES={R.drawable.virus_shot_main,R.drawable.virus_shot_spread,R.drawable.virus_shot_missile,R.drawable.virus_shot_laser,R.drawable.virus_shot_chain,R.drawable.virus_shot_gravity,R.drawable.virus_shot_frost,R.drawable.virus_shot_fission,R.drawable.virus_shot_turret,R.drawable.virus_shot_blade};
 static final int[] PACK_WEAPON=new int[]{R.drawable.virus_pack_power_blue,R.drawable.virus_weapon_spread,R.drawable.virus_weapon_missile,R.drawable.virus_weapon_laser,R.drawable.virus_pack_power_gold,R.drawable.virus_weapon_gravity,R.drawable.virus_pack_frost,R.drawable.virus_weapon_fission,R.drawable.virus_weapon_turret,R.drawable.virus_weapon_blade};
 static final int[] PACK_FX=new int[]{R.drawable.virus_pack_blast,R.drawable.virus_pack_ring,R.drawable.virus_pack_star,R.drawable.virus_pack_muzzle,R.drawable.virus_pack_spark,R.drawable.virus_fx_gravity,R.drawable.virus_pack_frost,R.drawable.virus_pack_fire,R.drawable.virus_pack_shield,R.drawable.virus_fx_entry,R.drawable.virus_fx_wing,R.drawable.virus_pack_star};
 static final int[] PACK_PROJECTILES=new int[]{R.drawable.virus_pack_shot_blue,R.drawable.virus_pack_shot_red,R.drawable.virus_shot_missile,R.drawable.virus_pack_shot_green,R.drawable.virus_shot_chain,R.drawable.virus_shot_gravity,R.drawable.virus_shot_frost,R.drawable.virus_shot_fission,R.drawable.virus_pack_shot_blue,R.drawable.virus_shot_blade};
 static final int[] PACK_BG=new int[]{R.drawable.virus_pack_bg_black,R.drawable.virus_pack_bg_blue,R.drawable.virus_pack_bg_purple};
 private final Bitmap[] enemies,bosses,ships,weapons,fx,projectiles,backgrounds;
 private final Bitmap[] explosionAtlases=new Bitmap[4];
 private final Bitmap[] enragedBosses=new Bitmap[BOSS.length];
 private final Context sectorAssets;
 private final boolean rasterPack;
 private Bitmap sectorFrame;
 private int sectorIndex=-1;
 private final RectF sectorBox=new RectF();
 private final Rect sourceRect=new Rect();
 final Bitmap background;
 private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
 private final RectF dst=new RectF();
 VirusArt(Context c){this(c,true);}
 VirusArt(Context c,boolean pack){sectorAssets=c;rasterPack=pack;sectorBox.set(0,0,VirusModel.W,VirusModel.H);enemies=new Bitmap[ENEMY.length];bosses=new Bitmap[BOSS.length];
   for(int i=0;i<enemies.length;i++){
    Bitmap sprite=pack&&i!=VirusModel.BOSS?VirusArchiveArt.sprite(c,"enemy-"+i+".webp"):null;
    enemies[i]=sprite!=null?sprite:pack?VirusOrbit.germ(i,false):bitmap(c,ENEMY[i],128);
   }
   for(int i=0;i<bosses.length;i++){
    Bitmap sprite=pack?VirusArchiveArt.sprite(c,"boss-"+i+"-0.webp"):null;
    bosses[i]=sprite!=null?sprite:pack?VirusOrbit.germ(i,true):bitmap(c,BOSS[i],192);
    if(pack)enragedBosses[i]=VirusArchiveArt.sprite(c,"boss-"+i+"-1.webp");
   }
   ships=new Bitmap[SHIPS.length];for(int i=0;i<ships.length;i++)ships[i]=shipPreview(c,i,pack);weapons=load(c,pack?PACK_WEAPON:WEAPON,96);fx=load(c,pack?PACK_FX:FX,128);projectiles=load(c,pack?PACK_PROJECTILES:PROJECTILES,96);backgrounds=load(c,pack?PACK_BG:new int[]{R.drawable.virus_backdrop,R.drawable.virus_bg_nebula,R.drawable.virus_bg_reactor},512);background=backgrounds[0];if(pack){for(int i=0;i<4;i++){Bitmap b=asset(c,"explosion_"+(i+1)+".png");if(b!=null&&b.getWidth()==768&&b.getHeight()==768)explosionAtlases[i]=b;}}}
 static Bitmap asset(Context c,String name){try(java.io.InputStream in=c.getAssets().open("virus/v5/"+name)){return BitmapFactory.decodeStream(in);}catch(java.io.IOException e){return null;}}
 // A single transparent overlay is held at a time. The legacy stars/corners
 // are used with the optional pack off or if an install lacks this bitmap.
 void prepareSector(int index) {
  if(!rasterPack||index==sectorIndex)return;
  sectorIndex=index;sectorFrame=null;
  try(java.io.InputStream in=sectorAssets.getAssets().open("virus/spectacle/sectors/sector-"+(index+1)+".png")) {
   sectorFrame=BitmapFactory.decodeStream(in);
  }catch(java.io.IOException ignored){}
 }
 boolean drawSector(Canvas c) {
  if(sectorFrame==null)return false;
  c.drawBitmap(sectorFrame,null,sectorBox,paint);
  return true;
 }
 static Bitmap shipPreview(Context c,int i,boolean pack){int index=skinIndex(i);if(pack&&index==0)return bitmap(c,R.drawable.virus_ship_aurora,320);Bitmap b=(pack||index==ARES)?asset(c,shipAsset(index)):null;if(b!=null)return b;int fallback=index==ARES?0:index;return bitmap(c,(pack?PACK_SHIP:SHIP)[fallback],128);}
 boolean drawBlast(Canvas c,float x,float y,float size,float progress,int variant){
  Bitmap atlas=explosionAtlases[Math.floorMod(variant,explosionAtlases.length)];if(atlas==null)return false;
  int frame=Math.max(0,Math.min(63,(int)(progress*64)));int sx=(frame%8)*96,sy=(frame/8)*96;
  sourceRect.set(sx,sy,sx+96,sy+96);dst.set(x-size/2,y-size/2,x+size/2,y+size/2);
  paint.setAlpha(255);c.drawBitmap(atlas,sourceRect,dst,paint);return true;
 }
 static Bitmap[] load(Context c,int[] ids,int size){Bitmap[] b=new Bitmap[ids.length];for(int i=0;i<ids.length;i++)b[i]=bitmap(c,ids[i],size);return b;}
 static Bitmap bitmap(Context c,int id,int size){Drawable drawable=c.getDrawable(id);Bitmap b=Bitmap.createBitmap(size,size,Bitmap.Config.ARGB_8888);drawable.setBounds(0,0,size,size);drawable.draw(new Canvas(b));return b;}
 Bitmap enemy(VirusModel.Virus v){
  if(v.type!=VirusModel.BOSS)return enemies[v.type];
  Bitmap phase=v.phase>0?enragedBosses[v.bossKind]:null;
  return phase==null?bosses[v.bossKind]:phase;
 }
 Bitmap ship(int i){return ships[Math.max(0,Math.min(ships.length-1,i))];}
 Bitmap weapon(int i){return weapons[Math.max(0,Math.min(weapons.length-1,i))];}
 Bitmap fx(int i){return fx[i];}
 Bitmap projectile(int i){return projectiles[Math.max(0,Math.min(projectiles.length-1,i))];}
 Bitmap background(int stage){return backgrounds[((Math.max(1,stage)-1)/5)%backgrounds.length];}
 void drawAlpha(Canvas c,Bitmap b,float x,float y,float w,float h,float angle,int alpha){paint.setAlpha(Math.max(0,Math.min(255,alpha)));if(angle==0)draw(c,b,x,y,w,h);else rotated(c,b,x,y,w,h,angle);paint.setAlpha(255);}
 void draw(Canvas c,Bitmap b,float x,float y,float w,float h){dst.set(x-w/2,y-h/2,x+w/2,y+h/2);c.drawBitmap(b,null,dst,paint);}
 void rotated(Canvas c,Bitmap b,float x,float y,float w,float h,float angle){c.save();c.rotate(angle,x,y);draw(c,b,x,y,w,h);c.restore();}
}
