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
import java.util.Locale;
import java.util.Random;

/** Arcade shooter: visible enemy HP, damage numbers, enemy attacks, boss waves,
 * pickups, score, restart. Everything is simulated and drawn on device. */
public final class Arcade2DView extends View {
    static final class Enemy {
        float x,y,r,speed,phase,fireClock;int hp,maxHp,attack;boolean boss;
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
    private static final class Pickup {
        float x,y;boolean heal;Pickup(float x,float y,boolean heal){this.x=x;this.y=y;this.heal=heal;}
    }
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Random rng=new Random(917);
    private final ArrayList<Enemy> enemies=new ArrayList<>();
    private final ArrayList<Bullet> bullets=new ArrayList<>();
    private final ArrayList<Floating> floats=new ArrayList<>();
    private final ArrayList<Pickup> drops=new ArrayList<>();
    private float shipX,shipY,shipTarget,spawnClock=0,shotClock=0,invulnerable=0;
    private float accumulator=0,worldTime=0;
    private int score=0,wave=1,playerHp=100,gun=1,bossesDefeated=0;
    private int kills=0;
    private boolean paused=false,gameOver=false;
    private long last=0;
    private int maxHp=100;
    public Arcade2DView(Context c){super(c);}
    private float d(float v){return v*getResources().getDisplayMetrics().density;}
    public void setPaused(boolean x){paused=x;last=0;invalidate();}
    public int score(){return score;}
    public int playerHp(){return playerHp;}
    public void reset(){
        enemies.clear();bullets.clear();floats.clear();drops.clear();
        score=0;wave=1;kills=0;gun=1;playerHp=maxHp=100;
        bossesDefeated=0;spawnClock=0;shotClock=0;worldTime=0;invulnerable=0;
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
            enemies.add(new Enemy(getWidth()*.5f,d(140),d(52),d(28),
                    90+currentWave*25,13+currentWave,boss));
            return;
        }
        if(currentWave%5==0&&hasBoss())return;
        float r=d(17+rng.nextInt(12));
        int hp=2+currentWave/2+rng.nextInt(Math.max(2,currentWave/2+2));
        float x=r+rng.nextFloat()*Math.max(1,getWidth()-2*r);
        enemies.add(new Enemy(x,d(95)-r,r,d(45+currentWave*7+rng.nextInt(27)),hp,8+currentWave,false));
    }
    private boolean hasBoss(){for(Enemy e:enemies)if(e.boss)return true;return false;}
    private void damagePlayer(int amount){
        if(invulnerable>0||gameOver)return;
        playerHp=Math.max(0,playerHp-amount);
        invulnerable=.45f;
        floats.add(new Floating(shipX,shipY-d(25),"-"+amount,0xFFFF8185));
        if(playerHp==0)gameOver=true;
    }
    private void explode(Enemy e){
        score+=e.boss?350:15+wave*2;kills++;
        floats.add(new Floating(e.x,e.y,e.boss?"BOSS +350":"+"+(15+wave*2),0xFFFFD384));
        if(e.boss){bossesDefeated++;wave++;}
        else if(kills%11==0){wave++;}
        if(rng.nextInt(e.boss?1:10)==0){drops.add(new Pickup(e.x,e.y,rng.nextBoolean()));}
    }
    private void step(float dt){
        if(gameOver)return;
        worldTime+=dt;spawnClock+=dt;shotClock+=dt;
        invulnerable=Math.max(0,invulnerable-dt);
        shipX+=(shipTarget-shipX)*Math.min(1,12*dt);
        shipX=Math.max(d(25),Math.min(getWidth()-d(25),shipX));
        if(spawnClock>Math.max(.22f,.85f-wave*.035f)){
            spawnClock=0;if(enemies.size()<15)spawn();
        }
        if(shotClock>.13f){
            shotClock=0;
            if(bullets.size()<110){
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
            float every=enemy.boss?.49f:1.4f;
            if(enemy.fireClock>every && enemy.y>d(90)&&enemy.y<shipY-d(55)){
                enemy.fireClock=0;
                float dx=shipX-enemy.x,dy=shipY-enemy.y;
                float length=Math.max(1,(float)Math.hypot(dx,dy));
                float speed=d(enemy.boss?235:170+wave*3);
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
                        e.hp-=b.damage;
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
                    floats.add(new Floating(shipX,shipY,"HP +24",0xFF7BEBAC));}
                else{gun=Math.min(4,gun+1);
                    floats.add(new Floating(shipX,shipY,"ATK UP",0xFFFFD78A));}
                iter.remove();
            }else if(p.y>getHeight())iter.remove();
        }
        for(Iterator<Floating> iter=floats.iterator();iter.hasNext();){
            Floating f=iter.next();f.y-=d(36)*dt;f.life-=dt;
            if(f.life<=0)iter.remove();
        }
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        long now=SystemClock.uptimeMillis();
        float dt=last==0?0:Math.min(.055f,(now-last)/1000f);last=now;
        if(!paused&&!gameOver){accumulator+=dt;int steps=0;
            while(accumulator>=1f/100&&steps++<7){step(1f/100);accumulator-=1f/100;}
        }
        c.drawColor(0xFF061525);
        for(int i=0;i<150;i++){
            float x=(i*7391L%Math.max(1,getWidth()));
            float y=(i*3797L + (long)(worldTime*20)*(i%3+1))%Math.max(1,getHeight());
            paint.setColor(i%5==0?0x7788F0E6:0x447ABCE2);
            c.drawCircle(x,y,d(i%4==0?1.7f:.8f),paint);
        }
        paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        paint.setTextAlign(Paint.Align.LEFT);paint.setColor(Color.WHITE);paint.setTextSize(d(14));
        c.drawText("SCORE  "+score+"    WAVE "+wave,d(14),d(94),paint);
        c.drawText("ATK "+(2+gun*2)+"  ×"+(gun>=2?3:1),d(14),d(115),paint);
        paint.setColor(0xFF36536A);c.drawRoundRect(getWidth()-d(145),d(91),getWidth()-d(12),d(104),d(5),d(5),paint);
        paint.setColor(playerHp>30?0xFF59DAA8:0xFFFF746F);
        c.drawRoundRect(getWidth()-d(145),d(91),getWidth()-d(145)+d(133)*playerHp/maxHp,
                d(104),d(5),d(5),paint);
        paint.setTextAlign(Paint.Align.RIGHT);paint.setTextSize(d(12));paint.setColor(Color.WHITE);
        c.drawText("HP "+playerHp+"/"+maxHp,getWidth()-d(13),d(118),paint);
        paint.setTextAlign(Paint.Align.LEFT);
        for(Bullet b:bullets){
            paint.setColor(b.hostile?0xFFFF806F:0xFF7BFFE0);
            c.drawCircle(b.x,b.y,b.r,paint);
            paint.setColor(b.hostile?0x44FF6B69:0x5547F7D9);c.drawCircle(b.x,b.y,b.r*2.1f,paint);
        }
        for(Enemy e:enemies){
            paint.setColor(e.boss?0xFFC18AFF:0xFFEC7582);
            float rr=e.r;
            Path path=new Path();path.moveTo(e.x,e.y-rr);
            path.lineTo(e.x+rr,e.y);path.lineTo(e.x,e.y+rr);
            path.lineTo(e.x-rr,e.y);path.close();c.drawPath(path,paint);
            paint.setColor(0xFFFFDCB4);c.drawCircle(e.x,e.y,rr*.20f,paint);
            float barW=rr*2.1f,barY=e.y-rr-d(12);
            paint.setColor(0xFF344559);c.drawRoundRect(e.x-barW/2,barY,
                    e.x+barW/2,barY+d(5),d(2),d(2),paint);
            paint.setColor(e.boss?0xFFFFB36C:0xFF94F2C0);
            c.drawRoundRect(e.x-barW/2,barY,e.x-barW/2+barW*
                    Math.max(0,e.hp)/(float)e.maxHp,barY+d(5),d(2),d(2),paint);
            paint.setColor(Color.WHITE);paint.setTextAlign(Paint.Align.CENTER);
            paint.setTextSize(d(e.boss?13:10));paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            c.drawText(e.boss?"BOSS "+e.hp+"/"+e.maxHp:""+e.hp,e.x,e.y+d(4),paint);
            paint.setTextAlign(Paint.Align.LEFT);
        }
        for(Pickup drop:drops){
            paint.setColor(drop.heal?0xFF76EBAD:0xFFFFDB83);
            c.drawCircle(drop.x,drop.y,d(12),paint);
            paint.setColor(0xFF183047);paint.setTextSize(d(9));paint.setTextAlign(Paint.Align.CENTER);
            c.drawText(drop.heal?"HP":"ATK",drop.x,drop.y+d(3),paint);
        }
        for(Floating f:floats){
            paint.setTextAlign(Paint.Align.CENTER);paint.setTextSize(d(13));
            paint.setColor(((int)(255*Math.min(1,f.life/.55f))<<24)|(f.color&0xffffff));
            c.drawText(f.text,f.x,f.y,paint);
        }
        if(invulnerable<=0||((int)(invulnerable*12)%2)==0){
            Path ship=new Path();ship.moveTo(shipX,shipY-d(24));
            ship.lineTo(shipX+d(22),shipY+d(20));
            ship.lineTo(shipX,shipY+d(11));ship.lineTo(shipX-d(22),shipY+d(20));ship.close();
            paint.setColor(0xFF5FBDFC);c.drawPath(ship,paint);
            paint.setColor(0xFFFFD083);c.drawCircle(shipX,shipY,d(5),paint);
        }
        if(gameOver){
            paint.setColor(0xDF061525);c.drawRoundRect(d(22),getHeight()*.34f,
                    getWidth()-d(22),getHeight()*.62f,d(20),d(20),paint);
            paint.setTextAlign(Paint.Align.CENTER);
            paint.setColor(0xFFFFAB98);paint.setTextSize(d(28));
            c.drawText("MISSION FAILED",getWidth()*.5f,getHeight()*.44f,paint);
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
