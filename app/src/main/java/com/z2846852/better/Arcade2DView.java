package com.z2846852.better;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.Random;

/** Arcade shooter: visible enemy HP, damage numbers, enemy attacks, boss waves,
 * pickups, score, restart. Everything is simulated and drawn on device. */
public final class Arcade2DView extends View {
    public interface CombatListener {
        void onFeedback(boolean killed,boolean playerHit,int power);
    }
    private CombatListener combatListener;
    public void setCombatListener(CombatListener listener){combatListener=listener;}
    static final class Enemy {
        float x,y,r,speed,phase,fireClock,hitFlash;int hp,maxHp,attack;boolean boss;
        Enemy(float x,float y,float r,float speed,int health,int damage,boolean boss){
            this.x=x;this.y=y;this.r=r;this.speed=speed;hp=maxHp=health;
            attack=damage;this.boss=boss;
        }
    }
    private static final class Bullet {
        float x,y,vx,vy,r;int damage;boolean hostile;
        Bullet(float x,float y,float vx,float vy,float r,int damage,boolean hostile){
            this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.r=r;
            this.damage=damage;this.hostile=hostile;
        }
    }
    private static final class Floating {
        float x,y,life;String text;int color;
        Floating(float x,float y,String text,int color){
            this.x=x;this.y=y;this.text=text;this.color=color;life=.65f;
        }
    }
    private static final class Impact {
        float x,y,vx,vy,life,full,size;int color;
        Impact(float x,float y,float vx,float vy,float life,float size,int color){
            this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.life=full=life;
            this.size=size;this.color=color;
        }
    }
    private static final class Pickup {
        float x,y;boolean heal;Pickup(float x,float y,boolean heal){this.x=x;this.y=y;this.heal=heal;}
    }
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final ArcadeSignal signal=new ArcadeSignal();
    private final Path wing=new Path(),armor=new Path(),ship=new Path(),fuselage=new Path();
    private ArcadeCue cues;
    private float overdrive;
    private boolean signalArmor;
    private final Random rng=new Random(917);
    private final ArrayList<Enemy> enemies=new ArrayList<>();
    private final ArrayList<Bullet> bullets=new ArrayList<>();
    private final ArrayList<Floating> floats=new ArrayList<>();
    private final ArrayList<Pickup> drops=new ArrayList<>();
    private final ArrayList<Impact> impacts=new ArrayList<>();
    private float hitScreenFlash=0,explosionFlash=0;
    private float shipX,shipY,shipTarget,spawnClock=0,shotClock=0,invulnerable=0;
    private float accumulator=0,worldTime=0;
    private int score=0,wave=1,playerHp=100,gun=1,bossesDefeated=0;
    private int kills=0,killStreak=0,pulseCharges=1;
    private float streakTime=0;
    private boolean paused=false,gameOver=false;
    private long last=0;
    private int maxHp=100;
    public Arcade2DView(Context c){super(c);}
    private float d(float v){return v*getResources().getDisplayMetrics().density;}
    public void setPaused(boolean x){paused=x;last=0;if(x&&cues!=null)cues.stop();invalidate();}
    void setCueEnabled(boolean enabled){
        if(cues==null&&enabled)cues=new ArcadeCue(getContext());
        if(cues!=null){cues.enabled=enabled;if(!enabled)cues.stop();}
    }
    void releaseCues(){if(cues!=null){cues.close();cues=null;}}
    public int score(){return score;}
    public int playerHp(){return playerHp;}
    public int pulseCharges(){return pulseCharges;}
    public void reset(){
        enemies.clear();bullets.clear();floats.clear();drops.clear();
        impacts.clear();hitScreenFlash=0;explosionFlash=0;
        signal.reset();overdrive=0;signalArmor=false;if(cues!=null)cues.stop();
        score=0;wave=1;kills=0;gun=1;playerHp=maxHp=100;
        bossesDefeated=0;spawnClock=0;shotClock=0;worldTime=0;invulnerable=0;
        pulseCharges=1;killStreak=0;streakTime=0;
        accumulator=0;last=0;gameOver=false;shipX=shipTarget=getWidth()*.5f;
        invalidate();
    }
    @Override protected void onSizeChanged(int w,int h,int ow,int oh){
        super.onSizeChanged(w,h,ow,oh);shipX=shipTarget=w*.5f;shipY=h-d(211);
    }
    private void spawn(){
        int currentWave=wave;
        boolean boss=currentWave%5==0&&!hasBoss()&&bossesDefeated<currentWave/5;
        if(boss){
            enemies.add(new Enemy(getWidth()*.5f,d(140),d(52),d(38),
                    110+currentWave*23,11+currentWave,boss));
            return;
        }
        if(currentWave%5==0&&hasBoss())return;
        float r=d(15+rng.nextInt(12));
        int hp=3+currentWave/2+rng.nextInt(Math.max(2,currentWave/2+2));
        float x=r+rng.nextFloat()*Math.max(1,getWidth()-2*r);
        enemies.add(new Enemy(x,d(95)-r,r,d(96+currentWave*11+rng.nextInt(44)),hp,6+currentWave,false));
    }
    private boolean hasBoss(){for(Enemy e:enemies)if(e.boss)return true;return false;}
    private void burst(float x,float y,int count,boolean large,int color){
        for(int i=0;i<count;i++){
            float angle=(float)(rng.nextFloat()*Math.PI*2);
            float speed=d((large?110:65)+rng.nextInt(large?150:75));
            float duration=large?.52f:.26f;
            impacts.add(new Impact(x,y,
                    (float)Math.cos(angle)*speed,(float)Math.sin(angle)*speed,
                    duration,d(large?3.7f:2.2f),color));
        }
        if(impacts.size()>330)impacts.subList(0,impacts.size()-330).clear();
    }
    /** One-touch screen-clearing ability. Bosses are damaged but not
     *  removed unless HP reaches zero. Charges replenish on progression.
     */
    public boolean usePulse(){
        if(gameOver||paused||pulseCharges<=0)return false;
        pulseCharges--;
        if(signal.interrupt()==ArcadeSignal.BROKEN){
            if(cues!=null)cues.play(ArcadeSignal.BROKEN);
            floats.add(new Floating(shipX,shipY-d(26),"扫描已打断",0xFF9DFFE1));
        }
        for(Iterator<Enemy> it=enemies.iterator();it.hasNext();){
            Enemy e=it.next();
            if(e.boss){
                e.hp-=85;e.hitFlash=.26f;burst(e.x,e.y,24,true,0xFF8EFFF5);
                if(e.hp>0)continue;
            }
            it.remove();explode(e);
        }
        for(Iterator<Bullet> it=bullets.iterator();it.hasNext();)
            if(it.next().hostile)it.remove();
        explosionFlash=.28f;
        hitScreenFlash=0;
        invalidate();return true;
    }
    private void damagePlayer(int amount){
        if(invulnerable>0||gameOver)return;
        playerHp=Math.max(0,playerHp-amount);
        killStreak=0;streakTime=0;
        invulnerable=.60f;hitScreenFlash=.20f;
        burst(shipX,shipY,11,true,0xFFFF766E);
        if(combatListener!=null)combatListener.onFeedback(false,true,amount);
        floats.add(new Floating(shipX,shipY-d(25),"-"+amount,0xFFFF8185));
        if(playerHp==0)gameOver=true;
    }
    private void explode(Enemy e){
        kills++;
        killStreak=streakTime>0?killStreak+1:1;
        streakTime=2.8f;
        int base=e.boss?350:15+wave*2;
        int bonus=(killStreak/3)*Math.min(24,killStreak)*3;
        score+=base+bonus;
        if(killStreak>=3)floats.add(new Floating(e.x,e.y-d(20),
                "连击×"+killStreak+"  +"+bonus,0xFFFFED96));
        floats.add(new Floating(e.x,e.y,e.boss?"首领 +350":"+"+(15+wave*2),0xFFFFD384));
        burst(e.x,e.y,e.boss?42:18,true,e.boss?0xFFFFCA6F:0xFFFE7EAF);
        explosionFlash=Math.max(explosionFlash,e.boss?.25f:.08f);
        if(combatListener!=null)combatListener.onFeedback(true,false,e.boss?160:55);
        if(e.boss){
            bossesDefeated++;wave++;
            pulseCharges=Math.min(3,pulseCharges+1);
        }else if(wave%5!=0&&kills%11==0){
            wave++;
            if(wave%3==0)pulseCharges=Math.min(3,pulseCharges+1);
        }
        if(rng.nextInt(e.boss?1:10)==0){drops.add(new Pickup(e.x,e.y,rng.nextBoolean()));}
    }
    private void step(float dt){
        if(gameOver)return;
        worldTime+=dt;spawnClock+=dt;shotClock+=dt;
        overdrive=Math.max(0,overdrive-dt);
        streakTime=Math.max(0,streakTime-dt);
        if(streakTime==0)killStreak=0;
        invulnerable=Math.max(0,invulnerable-dt);
        hitScreenFlash=Math.max(0,hitScreenFlash-dt);
        explosionFlash=Math.max(0,explosionFlash-dt);
        for(Enemy e:enemies)e.hitFlash=Math.max(0,e.hitFlash-dt);
        shipX+=(shipTarget-shipX)*Math.min(1,19*dt);
        shipX=Math.max(d(25),Math.min(getWidth()-d(25),shipX));
        signalBeat(dt);
        if(gameOver)return;
        if(spawnClock>Math.max(.16f,.53f-wave*.022f)){
            spawnClock=0;if(enemies.size()<24)spawn();
        }
        if(shotClock>(overdrive>0?.047f:.085f)){
            shotClock=0;
            if(bullets.size()<180){
                int attack=2+gun*2;
                bullets.add(new Bullet(shipX,shipY-d(23),0,-d(580),d(4),attack,false));
                if(gun>=2){
                    bullets.add(new Bullet(shipX-d(13),shipY-d(13),-d(67),-d(560),d(4),attack-1,false));
                    bullets.add(new Bullet(shipX+d(13),shipY-d(13),d(67),-d(560),d(4),attack-1,false));
                }
            }
        }
        for(Enemy enemy:enemies){
            enemy.phase+=dt;
            if(enemy.boss){enemy.x=getWidth()*.5f+(float)Math.sin(enemy.phase*.85)*getWidth()*.23f;
                enemy.y=d(135)+(float)Math.sin(enemy.phase*1.1)*d(12);
            }else{enemy.y+=enemy.speed*dt;
                enemy.x+= (float)Math.cos(enemy.phase*2.7f)*d(10)*dt;}
            enemy.fireClock+=dt;
            float every=enemy.boss?.34f:.88f;
            if(enemy.fireClock>every && enemy.y>d(90)&&enemy.y<shipY-d(55)){
                enemy.fireClock=0;
                float dx=shipX-enemy.x,dy=shipY-enemy.y;
                float length=Math.max(1,(float)Math.hypot(dx,dy));
                float speed=d(enemy.boss?270:205+wave*5);
                bullets.add(new Bullet(enemy.x,enemy.y,dx/length*speed,
                        dy/length*speed,d(enemy.boss?7:5),enemy.attack,true));
                if(enemy.boss){
                    bullets.add(new Bullet(enemy.x,enemy.y,d(-105),d(200),d(6),enemy.attack,true));
                    bullets.add(new Bullet(enemy.x,enemy.y,d(105),d(200),d(6),enemy.attack,true));
                }
            }
        }
        for(Iterator<Bullet> iter=bullets.iterator();iter.hasNext();){
            Bullet b=iter.next();b.x+=b.vx*dt;b.y+=b.vy*dt;
            if(b.x<-d(30)||b.x>getWidth()+d(30)||b.y<d(60)||b.y>shipY+d(75)){
                iter.remove();continue;
            }
            if(b.hostile){
                float dx=shipX-b.x,dy=shipY-b.y;
                if(dx*dx+dy*dy<(d(15)+b.r)*(d(15)+b.r)){
                    damagePlayer(b.damage);iter.remove();
                }
            }else{
                boolean hit=false;
                for(Iterator<Enemy> eIter=enemies.iterator();eIter.hasNext();){
                    Enemy e=eIter.next();float dx=e.x-b.x,dy=e.y-b.y;
                    if(dx*dx+dy*dy<(e.r+b.r)*(e.r+b.r)){
                        e.hp-=b.damage;e.hitFlash=.12f;
                        burst(b.x,b.y,e.boss?7:4,false,0xFFFFE7A3);
                        if(combatListener!=null)
                            combatListener.onFeedback(false,false,b.damage);
                        floats.add(new Floating(e.x+rng.nextInt(19)-9,e.y-d(10),
                                "-"+b.damage,0xFFFFE59B));
                        if(e.hp<=0){eIter.remove();explode(e);}
                        hit=true;break;
                    }
                }
                if(hit)iter.remove();
            }
        }
        for(Iterator<Enemy> iter=enemies.iterator();iter.hasNext();){
            Enemy e=iter.next();
            if(e.y>shipY+d(32)){iter.remove();damagePlayer(e.boss?20:10);continue;}
            float dx=e.x-shipX,dy=e.y-shipY;
            if(dx*dx+dy*dy<(e.r+d(13))*(e.r+d(13))){
                if(!e.boss)iter.remove();damagePlayer(e.boss?18:13);
            }
        }
        for(Iterator<Pickup> iter=drops.iterator();iter.hasNext();){
            Pickup p=iter.next();p.y+=d(110)*dt;
            float dx=p.x-shipX,dy=p.y-shipY;
            if(dx*dx+dy*dy<d(31)*d(31)){
                if(p.heal){playerHp=Math.min(maxHp,playerHp+24);
                    floats.add(new Floating(shipX,shipY,"生命 +24",0xFF7BEBAC));}
                else{gun=Math.min(4,gun+1);
                    floats.add(new Floating(shipX,shipY,"火力升级",0xFFFFD78A));}
                iter.remove();
            }else if(p.y>getHeight())iter.remove();
        }
        for(Iterator<Floating> iter=floats.iterator();iter.hasNext();){
            Floating f=iter.next();f.y-=d(36)*dt;f.life-=dt;
            if(f.life<=0)iter.remove();
        }
        for(Iterator<Impact> iter=impacts.iterator();iter.hasNext();){
            Impact f=iter.next();f.x+=f.vx*dt;f.y+=f.vy*dt;
            f.vx*=.962f;f.vy*=.962f;f.life-=dt;
            if(f.life<=0)iter.remove();
        }
    }
    private void signalBeat(float dt){
        if(getWidth()<=0||shipY<d(145))return;
        int event=signal.step(dt,wave,hasBoss(),shipX/getWidth(),d(15)/getWidth());
        if(event==ArcadeSignal.NONE)return;
        if(cues!=null)cues.play(event);
        if(event==ArcadeSignal.HIT){
            int hp=playerHp;
            damagePlayer(signal.kind==ArcadeSignal.BOSS?17:12);
            signalArmor=playerHp==hp;
        }
        if(event==ArcadeSignal.DODGED){
            overdrive=1.8f;
            score+=25;
            burst(shipX,shipY,12,false,0xFF7AFFB5);
        }
    }
    private void renderSignal(Canvas c){
        if(signal.phase==ArcadeSignal.NONE || gameOver)return;
        if(signal.phase==ArcadeSignal.TELL||signal.phase==ArcadeSignal.HIT){
            paint.setColor(signal.phase==ArcadeSignal.TELL?0x35FF766B:0x8CFFAB72);
            float top=d(144), bottom=shipY+d(18);
            signalBand(c,signal.left,signal.right,top,bottom);
            if(signal.kind==ArcadeSignal.FORK)signalBand(c,signal.forkLeft,signal.forkRight,top,bottom);
        }
    }
    private void signalBand(Canvas c,float left,float right,float top,float bottom){
        float l=left*getWidth(),r=right*getWidth();
        int fill=paint.getColor();
        c.drawRect(l,top,r,bottom,paint);
        paint.setStrokeWidth(d(2));paint.setColor(0xFFFFAD75);
        c.drawLine(l,top,l,bottom,paint);c.drawLine(r,top,r,bottom,paint);
        float xx=(l+r)*.5f;
        for(int i=0;i<3;i++){
            float y=top+(bottom-top)*(i+1)/4;
            c.drawLine(xx-d(9),y-d(5),xx,y+d(5),paint);
            c.drawLine(xx,y+d(5),xx+d(9),y-d(5),paint);
        }
        paint.setColor(fill);
    }
    private void renderSignalLabel(Canvas c){
        if(signal.phase==ArcadeSignal.NONE || gameOver)return;
        boolean tell=signal.phase==ArcadeSignal.TELL;
        float y=Math.max(d(178),shipY-d(79)),cx=getWidth()*.5f;
        float w=Math.min(d(251),getWidth()-d(16));
        paint.setColor(0xF4162037);
        c.drawRoundRect(cx-w*.5f,y-d(25),cx+w*.5f,y+d(13),d(9),d(9),paint);
        paint.setTextAlign(Paint.Align.CENTER);paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        paint.setColor(tell||signal.phase==ArcadeSignal.HIT?0xFFFFB078:0xFF8CFFCF);
        paint.setTextSize(d(13));
        String title=tell?(signal.kind==ArcadeSignal.FORK?"双翼封锁 · 进中间":"锁定扫描 · 离开亮区"):
                signal.phase==ArcadeSignal.DODGED?"闪开了！射速提升 · +25":
                signal.phase==ArcadeSignal.BROKEN?"清屏脉冲 · 扫描已打断":
                signalArmor?"扫描命中 · 装甲挡下":"扫描命中";
        c.drawText(title,cx,y-d(9),paint);
        paint.setTextSize(d(10));paint.setColor(0xFFE6F0FC);
        String hint=tell?"可横移避开，或用一发清屏脉冲":
                signal.phase==ArcadeSignal.DODGED?"短时间加速射击":"";
        if(!hint.isEmpty())c.drawText(hint,cx,y+d(4),paint);
        if(tell){
            paint.setColor(0xFFFFAE68);
            c.drawRect(cx-w*.45f,y+d(8),cx-w*.45f+w*.9f*signal.progress(),y+d(10),paint);
        }
        paint.setTextAlign(Paint.Align.LEFT);
    }

    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        long now=SystemClock.uptimeMillis();
        float dt=last==0?0:Math.min(.055f,(now-last)/1000f);last=now;
        if(!paused&&!gameOver){accumulator+=dt;int steps=0;
            while(accumulator>=1f/100&&steps++<7){step(1f/100);accumulator-=1f/100;}
        }
        c.drawColor(Ui.BG);
        for(int i=0;i<150;i++){
            float x=(i*7391L%Math.max(1,getWidth()));
            float y=(i*3797L + (long)(worldTime*20)*(i%3+1))%Math.max(1,getHeight());
            paint.setColor(i%5==0?0x7788F0E6:0x447ABCE2);
            c.drawCircle(x,y,d(i%4==0?1.7f:.8f),paint);
        }
        paint.setColor(0xE5162235);c.drawRoundRect(d(8),d(76),getWidth()-d(8),d(140),d(8),d(8),paint);
        paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        paint.setTextAlign(Paint.Align.LEFT);paint.setColor(Color.WHITE);paint.setTextSize(d(14));
        c.drawText("得分 "+score+"    波次 "+wave,d(14),d(94),paint);
        c.drawText("攻击 "+(2+gun*2)+"  ×"+(gun>=2?3:1)+
                "  脉冲×"+pulseCharges,d(14),d(115),paint);
        if(killStreak>=3){
            paint.setColor(0xFFFFE294);paint.setTextSize(d(12));
            c.drawText("连击 "+killStreak,d(14),d(134),paint);
            paint.setColor(Color.WHITE);
        }
        paint.setColor(0xFF36536A);c.drawRoundRect(getWidth()-d(145),d(91),getWidth()-d(12),d(104),d(5),d(5),paint);
        paint.setColor(playerHp>30?0xFF59DAA8:0xFFFF746F);
        c.drawRoundRect(getWidth()-d(145),d(91),getWidth()-d(145)+d(133)*playerHp/maxHp,
                d(104),d(5),d(5),paint);
        paint.setTextAlign(Paint.Align.RIGHT);paint.setTextSize(d(12));paint.setColor(Color.WHITE);
        c.drawText("生命 "+playerHp+"/"+maxHp,getWidth()-d(13),d(118),paint);
        paint.setTextAlign(Paint.Align.LEFT);
        renderSignal(c);
        for(Bullet b:bullets){
            paint.setStrokeWidth(Math.max(d(1.4f),b.r*.75f));
            paint.setColor(b.hostile?0x66FF8049:0x6684FFFF);
            c.drawLine(b.x-b.vx*.025f,b.y-b.vy*.025f,b.x,b.y,paint);
            paint.setColor(b.hostile?0xFFFF8650:0xFFB8FFFE);
            c.drawCircle(b.x,b.y,b.r,paint);
            paint.setColor(b.hostile?0x55FF6B69:0x5547F7D9);
            c.drawCircle(b.x,b.y,b.r*2.2f,paint);
        }
        for(Enemy e:enemies){
            float rr=e.r;
            // Procedural multi-layer enemy sprite (no copyrighted assets).
            // Bright damage flash, armored wings, glowing reactor and exhaust.
            c.save();c.translate(e.x,e.y);
            // Enemies advance DOWN from top of screen: point the nose down.
            c.rotate(180);
            paint.setColor(e.hitFlash>0?0xFFFFFFFF:
                    e.boss?0xFF9C72E4:0xFFE44872);
            wing.reset();
            wing.moveTo(0,-rr);wing.lineTo(rr*.23f,-rr*.35f);
            wing.lineTo(rr*.97f,rr*.62f);
            wing.lineTo(rr*.44f,rr*.33f);
            wing.lineTo(0,rr*.79f);
            wing.lineTo(-rr*.44f,rr*.33f);
            wing.lineTo(-rr*.97f,rr*.62f);
            wing.lineTo(-rr*.23f,-rr*.35f);wing.close();
            c.drawPath(wing,paint);
            paint.setColor(e.boss?0xFF311D65:0xFF602342);
            armor.reset();armor.moveTo(0,-rr*.82f);
            armor.lineTo(rr*.32f,rr*.28f);armor.lineTo(0,rr*.54f);
            armor.lineTo(-rr*.32f,rr*.28f);armor.close();c.drawPath(armor,paint);
            paint.setColor(0xFFA7F8FF);
            c.drawCircle(0,-rr*.08f,rr*.16f,paint);
            paint.setColor(0x55A8F5FF);
            c.drawCircle(0,-rr*.08f,rr*.31f,paint);
            paint.setColor(0xFFFFC46A);
            c.drawOval(-rr*.45f,rr*.48f,-rr*.24f,rr*.92f,paint);
            c.drawOval(rr*.24f,rr*.48f,rr*.45f,rr*.92f,paint);
            c.restore();
            float barW=rr*2.1f,barY=e.y-rr-d(12);
            paint.setColor(0xFF344559);c.drawRoundRect(e.x-barW/2,barY,
                    e.x+barW/2,barY+d(5),d(2),d(2),paint);
            paint.setColor(e.boss?0xFFFFB36C:0xFF94F2C0);
            c.drawRoundRect(e.x-barW/2,barY,e.x-barW/2+barW*
                    Math.max(0,e.hp)/(float)e.maxHp,barY+d(5),d(2),d(2),paint);
            paint.setColor(Color.WHITE);paint.setTextAlign(Paint.Align.CENTER);
            paint.setTextSize(d(e.boss?13:10));paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            c.drawText(e.boss?"首领 "+e.hp+"/"+e.maxHp:""+e.hp,e.x,e.y+d(4),paint);
            paint.setTextAlign(Paint.Align.LEFT);
        }
        for(Pickup drop:drops){
            paint.setColor(drop.heal?0xFF76EBAD:0xFFFFDB83);
            c.drawCircle(drop.x,drop.y,d(12),paint);
            paint.setColor(0xFF183047);paint.setTextSize(d(9));paint.setTextAlign(Paint.Align.CENTER);
            c.drawText(drop.heal?"血":"攻",drop.x,drop.y+d(3),paint);
        }
        for(Impact f:impacts){
            float fade=Math.max(0,f.life/f.full);
            paint.setColor(((int)(fade*255)<<24)|(f.color&0xFFFFFF));
            c.drawCircle(f.x,f.y,Math.max(.1f,f.size*fade),paint);
            paint.setColor(((int)(fade*60)<<24)|(f.color&0xFFFFFF));
            c.drawCircle(f.x,f.y,Math.max(.1f,f.size*2.4f*fade),paint);
        }
        if(hitScreenFlash>0){
            paint.setColor(((int)(70*hitScreenFlash/.20f)<<24)|0x00FF3840);
            c.drawRect(0,0,getWidth(),getHeight(),paint);
        }
        if(explosionFlash>0){
            paint.setColor(((int)(35*Math.min(1,explosionFlash/.25f))<<24)|0x00FFDFB0);
            c.drawRect(0,0,getWidth(),getHeight(),paint);
        }
        for(Floating f:floats){
            paint.setTextAlign(Paint.Align.CENTER);paint.setTextSize(d(13));
            paint.setColor(((int)(255*Math.min(1,f.life/.55f))<<24)|(f.color&0xffffff));
            c.drawText(f.text,f.x,f.y,paint);
        }
        if(invulnerable<=0||((int)(invulnerable*12)%2)==0){
            ship.reset();ship.moveTo(shipX,shipY-d(24));
            ship.lineTo(shipX+d(22),shipY+d(20));
            ship.lineTo(shipX,shipY+d(11));ship.lineTo(shipX-d(22),shipY+d(20));ship.close();
            paint.setColor(0xFF5FBDFC);c.drawPath(ship,paint);
            paint.setColor(0xFF18497F);
            fuselage.reset();fuselage.moveTo(shipX,shipY-d(19));
            fuselage.lineTo(shipX+d(9),shipY+d(13));
            fuselage.lineTo(shipX,shipY+d(4));
            fuselage.lineTo(shipX-d(9),shipY+d(13));fuselage.close();
            c.drawPath(fuselage,paint);
            paint.setColor(0xFFFFD083);c.drawCircle(shipX,shipY,d(5),paint);
            paint.setColor(0xFF7FECFF);
            c.drawOval(shipX-d(7),shipY+d(17),shipX-d(2),shipY+d(28),paint);
            c.drawOval(shipX+d(2),shipY+d(17),shipX+d(7),shipY+d(28),paint);
        }
        if(overdrive>0&&!gameOver){
            paint.setColor(0xFF7BFFD3);paint.setTextAlign(Paint.Align.CENTER);paint.setTextSize(d(10));
            c.drawText("加速射击",shipX,shipY+d(44),paint);
        }
        renderSignalLabel(c);
        if(gameOver){
            paint.setColor(0xDF061525);c.drawRoundRect(d(22),getHeight()*.34f,
                    getWidth()-d(22),getHeight()*.62f,d(20),d(20),paint);
            paint.setTextAlign(Paint.Align.CENTER);
            paint.setColor(0xFFFFAB98);paint.setTextSize(d(28));
            c.drawText("任务失败",getWidth()*.5f,getHeight()*.44f,paint);
            paint.setColor(Color.WHITE);paint.setTextSize(d(17));
            c.drawText("最终得分 "+score+"  ·  波次 "+wave,getWidth()*.5f,getHeight()*.50f,paint);
            paint.setTextSize(d(12));paint.setColor(0xFF9DBDD1);
            c.drawText("点击下方『重新开始』",getWidth()*.5f,getHeight()*.55f,paint);
        }
        paint.setTextAlign(Paint.Align.LEFT);
        if(!paused&&!gameOver)postInvalidateOnAnimation();
    }
    @Override public boolean onTouchEvent(MotionEvent ev){
        if(ev.getActionMasked()==MotionEvent.ACTION_DOWN||
                ev.getActionMasked()==MotionEvent.ACTION_MOVE){
            shipTarget=Math.max(d(22),Math.min(getWidth()-d(22),ev.getX()));
            invalidate();return true;
        }
        return true;
    }
}
