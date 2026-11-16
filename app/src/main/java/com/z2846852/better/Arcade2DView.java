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

/** One-touch shooter/dodger with score, hit detection, obstacles and restart. */
public final class Arcade2DView extends View {
    private static final class Thing {
        float x,y,r,speed;
        Thing(float x,float y,float r,float speed){this.x=x;this.y=y;this.r=r;this.speed=speed;}
    }
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Random rng=new Random();
    private final ArrayList<Thing> enemies=new ArrayList<>(),bullets=new ArrayList<>();
    private float shipX=200,shipY,enemyClock=0,shotClock=0,invincible=0;
    private int score=0,lives=3;
    private boolean paused=false,gameOver=false,touching=false;
    private long last=0;
    public Arcade2DView(Context c){super(c);}
    private float d(float dp){return dp*getResources().getDisplayMetrics().density;}
    public void setPaused(boolean value){paused=value;last=0;invalidate();}
    public void reset(){enemies.clear();bullets.clear();score=0;lives=3;enemyClock=0;shotClock=0;invincible=0;gameOver=false;last=0;shipX=getWidth()*.5f;invalidate();}
    @Override protected void onSizeChanged(int w,int h,int ow,int oh){super.onSizeChanged(w,h,ow,oh);shipX=w*.5f;shipY=h-d(213);}
    private void step(float dt){
        if(gameOver)return;
        enemyClock+=dt;shotClock+=dt;invincible=Math.max(0,invincible-dt);
        float difficulty=1+Math.min(2.3f,score/120f);
        if(enemyClock>Math.max(.32f,1.0f/difficulty)){
            enemyClock=0;
            float r=d(13+rng.nextInt(17));
            enemies.add(new Thing(r+rng.nextFloat()*(getWidth()-r*2),d(66)-r,r,d(100+score/3f+rng.nextInt(65))));
        }
        if(shotClock>.17f){shotClock=0;bullets.add(new Thing(shipX,shipY-d(21),d(4),d(510)));}
        for(Thing b:bullets)b.y-=b.speed*dt;
        for(Thing e:enemies)e.y+=e.speed*dt;
        for(Iterator<Thing> i=bullets.iterator();i.hasNext();){Thing b=i.next();if(b.y<d(55)){i.remove();continue;}
            boolean hit=false;
            for(Iterator<Thing> j=enemies.iterator();j.hasNext();){Thing e=j.next();float dx=e.x-b.x,dy=e.y-b.y;
                if(dx*dx+dy*dy<(e.r+b.r)*(e.r+b.r)){j.remove();score+=10;hit=true;break;}}
            if(hit)i.remove();
        }
        for(Iterator<Thing> i=enemies.iterator();i.hasNext();){Thing e=i.next();
            if(e.y>getHeight()-d(148)){i.remove();continue;}
            float dx=e.x-shipX,dy=e.y-shipY;
            if(invincible<=0&&dx*dx+dy*dy<(e.r+d(17))*(e.r+d(17))){i.remove();lives--;invincible=1.3f;if(lives<=0)gameOver=true;}
        }
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        long now=SystemClock.uptimeMillis();float dt=last==0?0:Math.min(.04f,(now-last)/1000f);last=now;
        if(!paused)step(dt);
        c.drawColor(0xFF091529);
        p.setStyle(Paint.Style.FILL);
        for(int i=0;i<100;i++){
            float x=(i*7391L%getWidth());float y=(i*3797L%Math.max(1,getHeight()-d(145)));
            p.setColor(i%4==0?0x7785EDE3:0x446EA8D2);c.drawCircle(x,y,i%3==0?d(1.6f):d(.8f),p);
        }
        p.setColor(0xFFB7D2E4);p.setTextSize(d(15));p.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        c.drawText("SCORE  "+score,d(20),d(101),p);
        p.setColor(0xFFFFB6AD);c.drawText("♥  "+lives,getWidth()-d(87),d(101),p);
        for(Thing b:bullets){p.setColor(0xFF63FAD7);c.drawRoundRect(b.x-d(2),b.y-d(9),b.x+d(2),b.y+d(6),d(2),d(2),p);}
        for(Thing e:enemies){p.setColor(0xFFB96266);c.drawCircle(e.x,e.y,e.r,p);
            p.setColor(0xFFFFC07D);c.drawCircle(e.x-e.r*.25f,e.y-e.r*.3f,e.r*.28f,p);
            p.setColor(0xFF80537F);c.drawCircle(e.x+e.r*.35f,e.y+e.r*.15f,e.r*.2f,p);
        }
        if(invincible<=0||((int)(invincible*10)%2)==0){
            Path ship=new Path();ship.moveTo(shipX,shipY-d(26));ship.lineTo(shipX+d(19),shipY+d(19));ship.lineTo(shipX,shipY+d(10));ship.lineTo(shipX-d(19),shipY+d(19));ship.close();
            p.setColor(0xFF71B4FA);c.drawPath(ship,p);p.setColor(0xFFFFD18B);c.drawCircle(shipX,shipY,d(5),p);
        }
        if(gameOver){
            p.setColor(0xCC091629);c.drawRect(0,d(130),getWidth(),getHeight()-d(160),p);
            p.setTextAlign(Paint.Align.CENTER);p.setColor(Color.WHITE);p.setTextSize(d(29));
            c.drawText("GAME OVER",getWidth()/2f,getHeight()*.46f,p);
            p.setTextSize(d(16));p.setColor(0xFF7BEAD1);c.drawText("得分 "+score+" · 点击下方重新开局",getWidth()/2f,getHeight()*.51f,p);
            p.setTextAlign(Paint.Align.LEFT);
        }
        if(!paused)postInvalidateOnAnimation();
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        if(e.getActionMasked()==MotionEvent.ACTION_DOWN||e.getActionMasked()==MotionEvent.ACTION_MOVE){
            shipX=Math.max(d(25),Math.min(getWidth()-d(25),e.getX()));
            touching=true;invalidate();return true;
        }
        if(e.getActionMasked()==MotionEvent.ACTION_UP||e.getActionMasked()==MotionEvent.ACTION_CANCEL){touching=false;return true;}
        return true;
    }
}
