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
import java.util.Random;

/** Actual 2D time-stepped balls, pairwise collision impulses and swipe launch. */
public final class Physics2DView extends View {
    private static final int MAX_BALLS=38;
    private static final class Ball {
        float x,y,vx,vy,r;int color;
        Ball(float x,float y,float vx,float vy,float radius,int c){
            this.x=x;this.y=y;this.vx=vx;this.vy=vy;r=radius;color=c;
        }
    }
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final ArrayList<Ball> balls=new ArrayList<>();
    private final Random rnd=new Random(3107);
    private final int[] shades={0xFF4BE3CE,0xFFFFC069,0xFF79A8FB,0xFFEF8FC1,0xFFECE5A6};
    private long last=0;
    private boolean gravity=true,paused=false,dragging=false;
    private float sx,sy,ex,ey;
    private float left,top,right,bottom;
    public Physics2DView(Context c){super(c);setLayerType(View.LAYER_TYPE_SOFTWARE,null);}
    private float d(float dp){return dp*getResources().getDisplayMetrics().density;}
    @Override protected void onSizeChanged(int w,int h,int oldW,int oldH){
        super.onSizeChanged(w,h,oldW,oldH);
        left=d(14);right=w-d(14);top=d(82);bottom=h-d(165);reset();
    }
    public void reset(){balls.clear();for(int i=0;i<9;i++)addRandom();last=0;invalidate();}
    public void setPaused(boolean b){paused=b;last=0;invalidate();}
    public boolean toggleGravity(){gravity=!gravity;invalidate();return gravity;}
    public void addRandom(){
        if(balls.size()>=MAX_BALLS||right-left<50||bottom-top<50)return;
        float radius=d(10+rnd.nextInt(13));
        float px=left+radius+rnd.nextFloat()*Math.max(1,right-left-radius*2);
        float py=top+radius+rnd.nextFloat()*Math.max(1,(bottom-top)*.48f-radius*2);
        Ball ball=new Ball(px,py,(rnd.nextFloat()-.5f)*200,(rnd.nextFloat()-.5f)*160,
                radius,shades[rnd.nextInt(shades.length)]);
        balls.add(ball);invalidate();
    }
    private void simulate(float dt){
        if(dt<=0)return;
        for(Ball b:balls){
            if(gravity)b.vy+=d(510)*dt;
            b.vx*=.999f;b.vy*=.999f;
            b.x+=b.vx*dt;b.y+=b.vy*dt;
            if(b.x-b.r<left){b.x=left+b.r;b.vx=Math.abs(b.vx)*.85f;}
            if(b.x+b.r>right){b.x=right-b.r;b.vx=-Math.abs(b.vx)*.85f;}
            if(b.y-b.r<top){b.y=top+b.r;b.vy=Math.abs(b.vy)*.85f;}
            if(b.y+b.r>bottom){b.y=bottom-b.r;b.vy=-Math.abs(b.vy)*.83f;}
        }
        // Disk-disk overlap resolution + normal restitution impulse.
        for(int i=0;i<balls.size();i++)for(int j=i+1;j<balls.size();j++){
            Ball a=balls.get(i),b=balls.get(j);
            float dx=b.x-a.x,dy=b.y-a.y;
            float dist2=dx*dx+dy*dy,min=a.r+b.r;
            if(dist2>=min*min)continue;
            float dist=(float)Math.sqrt(Math.max(.001f,dist2));
            float nx=dx/dist,ny=dy/dist;
            float overlap=min-dist;
            a.x-=nx*overlap*.5f;a.y-=ny*overlap*.5f;
            b.x+=nx*overlap*.5f;b.y+=ny*overlap*.5f;
            float relative=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
            if(relative>=0)continue;
            float ma=a.r*a.r,mb=b.r*b.r;
            float impulse=-(1+.87f)*relative/(1/ma+1/mb);
            a.vx-=impulse*nx/ma;a.vy-=impulse*ny/ma;
            b.vx+=impulse*nx/mb;b.vy+=impulse*ny/mb;
        }
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        long now=SystemClock.uptimeMillis();
        float dt=last==0?0:Math.min(.035f,(now-last)/1000f);last=now;
        if(!paused){simulate(dt);}
        c.drawColor(0xFF0A1729);
        p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(d(1));p.setColor(0x2234C7D1);
        for(float y=top;y<=bottom;y+=d(32))c.drawLine(left,y,right,y,p);
        for(float x=left;x<=right;x+=d(32))c.drawLine(x,top,x,bottom,p);
        p.setStrokeWidth(d(2));p.setColor(0xFF426B81);
        c.drawRoundRect(left,top,right,bottom,d(13),d(13),p);
        p.setStyle(Paint.Style.FILL);
        for(Ball b:balls){
            p.setColor(0x33000000);c.drawCircle(b.x+d(3),b.y+d(4),b.r,p);
            p.setColor(b.color);c.drawCircle(b.x,b.y,b.r,p);
            p.setColor(0x66FFFFFF);c.drawCircle(b.x-b.r*.28f,b.y-b.r*.28f,b.r*.27f,p);
        }
        if(dragging){
            p.setStyle(Paint.Style.STROKE);p.setColor(0xFFFFD18E);p.setStrokeWidth(d(3));
            c.drawLine(sx,sy,ex,ey,p);
            p.setStyle(Paint.Style.FILL);c.drawCircle(sx,sy,d(7),p);
        }
        p.setTextSize(d(15));p.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        p.setColor(Color.WHITE);
        c.drawText("2D PHYSICS  •  "+balls.size()+" balls",d(22),d(112),p);
        p.setTypeface(android.graphics.Typeface.DEFAULT);
        p.setTextSize(d(12));p.setColor(0xFFB7D2DD);
        c.drawText(gravity?"重力 ON · 碰撞 ON":"零重力 · 碰撞 ON",d(22),d(134),p);
        if(!paused)postInvalidateOnAnimation();
    }
    @Override public boolean onTouchEvent(MotionEvent ev){
        float x=ev.getX(),y=ev.getY();
        switch(ev.getActionMasked()){
            case MotionEvent.ACTION_DOWN:
                if(y<top||y>bottom)return true;
                sx=ex=x;sy=ey=y;dragging=true;invalidate();return true;
            case MotionEvent.ACTION_MOVE:
                if(dragging){ex=x;ey=y;invalidate();}return true;
            case MotionEvent.ACTION_UP:
                if(dragging && balls.size()<MAX_BALLS){
                    float dx=ex-sx,dy=ey-sy;
                    float rad=d(15);
                    Ball b=new Ball(Math.max(left+rad,Math.min(right-rad,sx)),
                            Math.max(top+rad,Math.min(bottom-rad,sy)),
                            dx*2.2f,dy*2.2f,rad,shades[rnd.nextInt(shades.length)]);
                    balls.add(b);
                }
                dragging=false;invalidate();return true;
            case MotionEvent.ACTION_CANCEL:dragging=false;invalidate();return true;
            default:return true;
        }
    }
}
