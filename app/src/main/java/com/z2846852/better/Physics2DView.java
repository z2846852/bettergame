package com.z2846852.better;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.SystemClock;
import android.graphics.RectF;
import android.view.MotionEvent;
import android.view.View;
import java.util.ArrayList;
import java.util.Random;

/** Suika-style sensor-tilt merge game. Ball physics is intentionally lightweight,
 * not a production continuous rigid body solver. No network or assets required. */
public final class Physics2DView extends View {
    public interface MergeListener { void onMerge(int mergedValue,int combo); }
    private MergeListener mergeListener;
    public void setMergeListener(MergeListener listener){mergeListener=listener;}
    private static final int MAX_BALLS=74;
    private final MergeDangerTimer dangerTimer=new MergeDangerTimer();
    private static final class Ball {
        float x,y,vx,vy,r;int value;float age;
        boolean pinned=false;float pinX,pinY;
        Ball(float x,float y,float vx,float vy,float r,int value){
            this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.r=r;this.value=value;
        }
    }
    private static final class Blocker {
        float x,y,r;
        Blocker(float x,float y,float r){this.x=x;this.y=y;this.r=r;}
    }
    private static final class Spark {
        float x,y,life,dx,dy;int color;
        Spark(float x,float y,float dx,float dy,int color){
            this.x=x;this.y=y;this.dx=dx;this.dy=dy;this.color=color;life=0.48f;
        }
    }
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final ArrayList<Ball> balls=new ArrayList<>();
    private final ArrayList<Blocker> blockers=new ArrayList<>();
    private final ArrayList<Spark> sparks=new ArrayList<>();
    private final Random random=new Random(2781);
    private final int[] palette={0xFF64DCE2,0xFF75B9FE,0xFFAF9AFB,0xFFE59DED,
            0xFFFFA78C,0xFFFFC57D,0xFFFFDF78,0xFF93E8AA,0xFF76E6D9,0xFFFF899F};
    private boolean paused=false,over=false,tiltEnabled=true,aiming=false;
    private boolean blockersOn=false,rackOn=false;
    private final MergeDropCadence dropCadence=new MergeDropCadence();
    private int score=0,best=0,highest=2,next=2,combo=0;
    private float tilt=0,aimX=0,left,top,right,bottom,warningLine,mergeFlash=0;
    private float chainWindow=0,mergeCaptionLife=0,mergeX=0,mergeY=0;
    private String mergeCaption="";
    private long last=0;private float accumulator=0;
    private String endReason="";
    public Physics2DView(Context c){super(c);setFocusable(true);}
    private float d(float v){return v*getResources().getDisplayMetrics().density;}
    @Override protected void onSizeChanged(int w,int h,int ow,int oh){
        super.onSizeChanged(w,h,ow,oh);
        left=d(15);right=w-d(15);top=d(112);bottom=h-d(155);
        warningLine=top+d(105);aimX=(left+right)*.5f;reset();
    }
    public void reset(){
        balls.clear();blockers.clear();sparks.clear();score=0;highest=2;combo=0;
        dropCadence.cancel();
        dangerTimer.reset();mergeFlash=0;chainWindow=0;
        mergeCaptionLife=0;mergeCaption="";
        over=false;endReason="";aimX=(left+right)*.5f;next=pick();last=0;accumulator=0;
        if(right-left>d(140)){
            // A small initial stack makes the first second playable.
            for(int i=0;i<4;i++){
                int v=i%2==0?2:4;float r=radius(v);
                balls.add(new Ball(left+d(56+i*52),bottom-r-d(2),0,0,r,v));
            }
        }
        initializeObstacles();
        invalidate();
    }
    public void setObstacles(boolean inertBalls,boolean hexRack){
        if(blockersOn==inertBalls&&rackOn==hexRack)return;
        blockersOn=inertBalls;rackOn=hexRack;reset();
    }
    public boolean obstaclesOn(){return blockersOn;}
    public boolean rackOn(){return rackOn;}
    private void initializeObstacles(){
        if(right-left<d(150))return;
        if(blockersOn){
            blockers.add(new Blocker(left+(right-left)*.27f,bottom-d(105),d(25)));
            blockers.add(new Blocker(left+(right-left)*.73f,bottom-d(208),d(22)));
        }
        if(rackOn){
            float cx=(left+right)*.5f;
            float cy=Math.max(warningLine+d(93),bottom-d(142));
            float orbit=d(52);
            int[] initial={2,4,8,16,4,2};
            for(int i=0;i<6;i++){
                double angle=2*Math.PI*i/6-Math.PI/2;
                float px=cx+(float)Math.cos(angle)*orbit;
                float py=cy+(float)Math.sin(angle)*orbit;
                int value=initial[i];
                Ball b=new Ball(px,py,0,0,radius(value),value);
                b.pinned=true;b.pinX=px;b.pinY=py;b.age=2;
                balls.add(b);
            }
        }
    }
    public void beginAutoDrop(){dropCadence.press();invalidate();}
    public void endAutoDrop(){
        if(dropCadence.release()>0)drop();
        invalidate();
    }
    public void cancelAutoDrop(){dropCadence.cancel();}
    private int pick(){return MergeRules.SPAWN[random.nextInt(MergeRules.SPAWN.length)];}
    public void setPaused(boolean x){paused=x;last=0;invalidate();}
    public boolean toggleGravity(){tiltEnabled=!tiltEnabled;invalidate();return tiltEnabled;}
    public void setTilt(float value){tilt=clamp(value,-1,1);}
    public String gameStatus(){return over?"游戏结束 · "+endReason:"正在合成";}
    public int score(){return score;}
    public int highest(){return highest;}
    public float dangerRemaining(){return dangerTimer.remaining();}
    public boolean dangerActive(){return dangerTimer.elapsed()>0;}
    private float radius(int value){return (float)(d(15)*MergeRules.radiusScale(value));}
    public void addRandom(){drop();}
    public void drop(){
        if(over||paused||right-left<d(80))return;
        // Rapid taps are legal, even when the spawn location overlaps
        // another ball. The physics/merge solver resolves the contact.
        // The capacity is a performance limit, NOT an instant-loss rule.
        if(balls.size()>=MAX_BALLS)return;
        float r=radius(next),x=clamp(aimX,left+r+1,right-r-1),y=top+d(45);
        balls.add(new Ball(x,y,(random.nextFloat()-.5f)*d(20),0,r,next));
        next=pick();invalidate();
    }
    private static float clamp(float v,float a,float b){return Math.max(a,Math.min(b,v));}
    private void sparkle(float x,float y,int color){
        for(int i=0;i<10;i++){
            float ang=(float)(i*Math.PI*2/10);
            sparks.add(new Spark(x,y,(float)Math.cos(ang)*d(80),
                    (float)Math.sin(ang)*d(80),color));
        }
    }
    private int color(int value){
        int exponent=Integer.numberOfTrailingZeros(value);
        return palette[Math.min(palette.length-1,Math.max(0,exponent-1))];
    }
    private void tick(float dt){
        for(int i=dropCadence.step(dt);i>0;i--)drop();
        chainWindow=Math.max(0,chainWindow-dt);
        mergeCaptionLife=Math.max(0,mergeCaptionLife-dt);
        float accX=tiltEnabled?tilt*d(520):0;
        for(Ball b:balls){
            b.age+=dt;
            if(b.pinned){
                b.x=b.pinX;b.y=b.pinY;b.vx=b.vy=0;
                continue;
            }
            b.vy+=d(720)*dt;
            b.vx+=accX*dt;
            b.vx*=.997f;b.vy*=.997f;
            b.x+=b.vx*dt;b.y+=b.vy*dt;
            if(b.x-b.r<left){b.x=left+b.r;b.vx=Math.abs(b.vx)*.39f;}
            if(b.x+b.r>right){b.x=right-b.r;b.vx=-Math.abs(b.vx)*.39f;}
            if(b.y+b.r>bottom){b.y=bottom-b.r;b.vy=-Math.abs(b.vy)*.25f;b.vx*=.93f;}
            if(b.y-b.r<top){b.y=top+b.r;b.vy=Math.abs(b.vy)*.12f;}
        }
        // Inert obstacles have no numeric value and can never merge.
        for(Ball ball:balls){
            if(ball.pinned)continue;
            for(Blocker block:blockers){
                float dx=ball.x-block.x,dy=ball.y-block.y;
                float min=ball.r+block.r;
                float dist=(float)Math.hypot(dx,dy);
                if(dist>=min)continue;
                float nx=dist<.0001f?1:dx/dist,ny=dist<.0001f?0:dy/dist;
                ball.x=block.x+nx*(min+.2f);
                ball.y=block.y+ny*(min+.2f);
                float toward=ball.vx*nx+ball.vy*ny;
                if(toward<0){
                    ball.vx-=toward*1.20f*nx;
                    ball.vy-=toward*1.20f*ny;
                }
            }
        }
        for(int round=0;round<3;round++){
            boolean merged=false;
            for(int i=0;i<balls.size();i++){
                Ball a=balls.get(i);
                for(int j=i+1;j<balls.size();j++){
                    Ball b=balls.get(j);
                    float dx=b.x-a.x,dy=b.y-a.y,min=a.r+b.r;
                    float squared=dx*dx+dy*dy;
                    if(squared>=min*min)continue;
                    float dist=(float)Math.sqrt(Math.max(.0001f,squared));
                    float nx=dist<.01f?1:dx/dist,ny=dist<.01f?0:dy/dist;
                    if(MergeObstacleRules.canCombine(a.value,b.value,a.pinned,b.pinned)){
                        // A hex rack ball is welded to its position, but may
                        // consume a matching loose ball and upgrade its value.
                        Ball keeper=MergeObstacleRules.keepFirst(a.pinned,b.pinned)?a:b;
                        Ball consumed=keeper==a?b:a;
                        int newValue=MergeRules.merge(a.value,b.value);
                        float fx=keeper.pinned?keeper.pinX:(a.x+b.x)*.5f;
                        float fy=keeper.pinned?keeper.pinY:(a.y+b.y)*.5f;
                        float vx=(a.vx+b.vx)*.5f;
                        float vy=Math.min(a.vy,b.vy)-d(75);
                        keeper.x=fx;keeper.y=fy;keeper.value=newValue;
                        keeper.vx=keeper.pinned?0:vx;
                        keeper.vy=keeper.pinned?0:vy;
                        keeper.r=radius(newValue);keeper.age=0;
                        balls.remove(consumed);
                        int added=MergeRules.scoreForMerge(newValue);
                        combo=chainWindow>0?combo+1:1;chainWindow=1.25f;
                        int bonus=(combo-1)*Math.max(2,added/8);
                        score+=added+bonus;best=Math.max(best,score);
                        highest=Math.max(highest,newValue);mergeFlash=.28f;
                        mergeCaption="+"+(added+bonus)+(combo>1?"  连锁×"+combo:"");
                        mergeCaptionLife=.80f;mergeX=fx;mergeY=fy;
                        sparkle(fx,fy,color(newValue));
                        if(mergeListener!=null)mergeListener.onMerge(newValue,combo);
                        merged=true;break;
                    }
                    if(a.pinned&&b.pinned)continue;
                    float correction=(min-dist)+.03f;
                    if(a.pinned){
                        b.x+=nx*correction;b.y+=ny*correction;
                        float v=b.vx*nx+b.vy*ny;
                        if(v<0){b.vx-=1.18f*v*nx;b.vy-=1.18f*v*ny;}
                    }else if(b.pinned){
                        a.x-=nx*correction;a.y-=ny*correction;
                        float v=a.vx*nx+a.vy*ny;
                        if(v>0){a.vx-=1.18f*v*nx;a.vy-=1.18f*v*ny;}
                    }else{
                        a.x-=nx*correction*.5f;a.y-=ny*correction*.5f;
                        b.x+=nx*correction*.5f;b.y+=ny*correction*.5f;
                        float impulse=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
                        if(impulse<0){
                            float k=-(1+.22f)*impulse*.5f;
                            a.vx-=k*nx;a.vy-=k*ny;
                            b.vx+=k*nx;b.vy+=k*ny;
                        }
                    }
                }
                if(merged)break;
            }
            if(merged)continue;
        }
        // A sustained stack is the ONLY game-over condition. New launch
        // particles are exempt while falling; a brief protrusion resets
        // immediately once cleared, it cannot add up across separate taps.
        boolean high=false;
        for(Ball b:balls){
            if(b.y-b.r<warningLine&&b.age>1.1f){high=true;break;}
        }
        dangerTimer.update(high,dt);
        if(dangerTimer.expired()){
            over=true;endReason="危险线连续超限 5 秒";
        }
        for(int i=sparks.size()-1;i>=0;i--){
            Spark s=sparks.get(i);s.x+=s.dx*dt;s.y+=s.dy*dt;s.life-=dt;
            if(s.life<=0)sparks.remove(i);
        }
        mergeFlash=Math.max(0,mergeFlash-dt);
    }
    @Override protected void onDraw(Canvas canvas){
        super.onDraw(canvas);
        long now=SystemClock.uptimeMillis();
        float dt=last==0?0:Math.min(.060f,(now-last)/1000f);last=now;
        if(!paused&&!over){accumulator+=dt;int steps=0;
            while(accumulator>=1f/120&&steps++<9){tick(1f/120);accumulator-=1f/120;}
        }
        canvas.drawColor(0xFF081723);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(0xFF162D40);
        canvas.drawRoundRect(left,top,right,bottom,d(14),d(14),paint);
        for(int k=0;k<12;k++){
            float y=top+(bottom-top)*k/12;
            paint.setColor(0x1734BDD4);paint.setStrokeWidth(d(1));
            canvas.drawLine(left,y,right,y,paint);
        }
        paint.setColor(dangerActive()?0xFFFF575A:0xCCF4A468);
        paint.setStrokeWidth(d(2));
        for(float x=left;x<right;x+=d(12))canvas.drawLine(x,warningLine,Math.min(x+d(6),right),warningLine,paint);
        paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        paint.setTextAlign(Paint.Align.LEFT);paint.setTextSize(d(14));
        paint.setColor(Color.WHITE);canvas.drawText("分数  "+score,left+d(8),top-d(44),paint);
        paint.setTextSize(d(12));paint.setColor(0xFFB3D7DF);
        canvas.drawText("最大 "+highest+"   ·   下一个 "+next,left+d(9),top-d(21),paint);
        paint.setTextAlign(Paint.Align.RIGHT);paint.setColor(0xFF7EE6CF);
        canvas.drawText("倾斜 "+(tiltEnabled?String.format(java.util.Locale.US,"%+.0f%%",tilt*100):"关"),right-d(6),top-d(21),paint);
        paint.setTextAlign(Paint.Align.LEFT);
        paint.setColor(0x99FAD3A6);paint.setTextSize(d(10));
        canvas.drawText("警戒线 · 连续超限 5 秒才失败",left+d(10),warningLine-d(7),paint);
        if(dangerActive()&&!over){
            paint.setColor(0xCFFF694C);
            float fraction=dangerTimer.elapsed()/MergeDangerTimer.LIMIT_SECONDS;
            canvas.drawRoundRect(left,top-d(7),
                    left+(right-left)*fraction,top-d(2),d(2),d(2),paint);
        }
        // Obstacles are below the incoming-ball launcher: no-number
        // bumper balls cannot merge. Hex braces keep six mounted balls fixed.
        if(rackOn){
            float cx=(left+right)*.5f;
            float cy=Math.max(warningLine+d(93),bottom-d(142));
            float orbit=d(52);
            Path hex=new Path();
            for(int i=0;i<6;i++){
                double angle=2*Math.PI*i/6-Math.PI/2;
                float x=cx+(float)Math.cos(angle)*orbit;
                float y=cy+(float)Math.sin(angle)*orbit;
                if(i==0)hex.moveTo(x,y);else hex.lineTo(x,y);
            }
            hex.close();
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(d(4));paint.setColor(0xFFD7A568);
            canvas.drawPath(hex,paint);paint.setStyle(Paint.Style.FILL);
            paint.setColor(0xAA394558);
            canvas.drawCircle(cx,cy,d(16),paint);
            paint.setColor(0xFFFFE9AE);paint.setTextSize(d(10));
            paint.setTextAlign(Paint.Align.CENTER);
            canvas.drawText("固定架",cx,cy+d(4),paint);
        }
        for(Blocker block:blockers){
            paint.setColor(0xFF475C66);
            canvas.drawCircle(block.x,block.y,block.r,paint);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(d(3));paint.setColor(0xFFFFAB75);
            canvas.drawCircle(block.x,block.y,block.r-d(3),paint);
            canvas.drawLine(block.x-block.r*.55f,block.y-block.r*.55f,
                    block.x+block.r*.55f,block.y+block.r*.55f,paint);
            canvas.drawLine(block.x+block.r*.55f,block.y-block.r*.55f,
                    block.x-block.r*.55f,block.y+block.r*.55f,paint);
            paint.setStyle(Paint.Style.FILL);
        }
        for(Ball b:balls){
            int col=color(b.value);
            paint.setColor(0x66000000);canvas.drawCircle(b.x+d(2),b.y+d(4),b.r,paint);
            paint.setColor(col);canvas.drawCircle(b.x,b.y,b.r,paint);
            if(b.pinned){
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeWidth(d(3));paint.setColor(0xFFFFDB8A);
                canvas.drawCircle(b.x,b.y,b.r+d(3),paint);
                paint.setStyle(Paint.Style.FILL);
            }
            paint.setStyle(Paint.Style.STROKE);paint.setColor(0x99FFFFFF);paint.setStrokeWidth(d(1.4f));
            canvas.drawCircle(b.x,b.y,b.r-d(2),paint);paint.setStyle(Paint.Style.FILL);
            paint.setTextSize(d(b.value>=128?11:13));paint.setColor(0xFF102330);
            paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            paint.setTextAlign(Paint.Align.CENTER);
            canvas.drawText(""+b.value,b.x,b.y+d(4),paint);
        }
        for(Spark s:sparks){
            int alpha=(int)(Math.min(1,s.life/.48f)*255);
            paint.setColor((alpha<<24)|(s.color&0xFFFFFF));canvas.drawCircle(s.x,s.y,d(3),paint);
        }
        if(mergeFlash>0){
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(d(3));
            paint.setColor(((int)(mergeFlash/.28f*150)<<24)|0x00FEE4A0);
            canvas.drawCircle(mergeX,mergeY,
                    d(24)+(1-mergeFlash/.28f)*d(55),paint);
            paint.setStyle(Paint.Style.FILL);
        }
        if(mergeCaptionLife>0){
            paint.setTextAlign(Paint.Align.CENTER);
            paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            paint.setTextSize(d(16));
            int alpha=(int)(255*Math.min(1,mergeCaptionLife/.35f));
            paint.setColor((alpha<<24)|0x00FFF2B3);
            canvas.drawText(mergeCaption,mergeX,
                    mergeY-d(30)-(1-mergeCaptionLife/.80f)*d(18),paint);
        }
        if(!over){
            float rad=radius(next);
            paint.setColor(0x55FFFFFF);paint.setStrokeWidth(d(1));
            for(float y=top+d(50);y<bottom;y+=d(18))canvas.drawLine(aimX,y,aimX,Math.min(y+d(8),bottom),paint);
            paint.setColor(color(next));canvas.drawCircle(aimX,top+d(48),rad,paint);
            paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);paint.setTextSize(d(12));
            paint.setTextAlign(Paint.Align.CENTER);paint.setColor(0xFF102330);
            canvas.drawText(""+next,aimX,top+d(52),paint);
        }
        if(dangerActive()&&!over){
            paint.setTextAlign(Paint.Align.CENTER);paint.setTextSize(d(15));
            paint.setColor(0xFFFF988C);
            canvas.drawText(String.format(java.util.Locale.CHINA,
                    "⚠ 危险！%.1f 秒后失败",dangerTimer.remaining()),
                    getWidth()*.5f,warningLine+d(25),paint);
        }
        if(over){
            paint.setColor(0xDF091827);canvas.drawRoundRect(left+d(15),getHeight()*.35f,
                    right-d(15),getHeight()*.61f,d(18),d(18),paint);
            paint.setTextAlign(Paint.Align.CENTER);paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            paint.setColor(0xFFFFC58E);paint.setTextSize(d(27));
            canvas.drawText("游戏结束",getWidth()*.5f,getHeight()*.43f,paint);
            paint.setColor(Color.WHITE);paint.setTextSize(d(18));
            canvas.drawText("最终积分  "+score,getWidth()*.5f,getHeight()*.49f,paint);
            paint.setColor(0xFFABC8DA);paint.setTextSize(d(12));
            canvas.drawText(endReason+" · 点击重置再玩",getWidth()*.5f,getHeight()*.54f,paint);
        }
        paint.setTextAlign(Paint.Align.LEFT);
        if(!paused&&!over)postInvalidateOnAnimation();
    }
    @Override public boolean onTouchEvent(MotionEvent event){
        int action=event.getActionMasked();
        if(action==MotionEvent.ACTION_DOWN){
            if(event.getY()>=top-d(12)&&event.getY()<=bottom){
                aimX=clamp(event.getX(),left+radius(next),right-radius(next));
                aiming=true;beginAutoDrop();
            }
            return true;
        }
        if(action==MotionEvent.ACTION_MOVE){
            if(aiming){
                aimX=clamp(event.getX(),left+radius(next),right-radius(next));
                invalidate();
            }
            return true;
        }
        if(action==MotionEvent.ACTION_UP){
            if(aiming){endAutoDrop();aiming=false;}
            return true;
        }
        if(action==MotionEvent.ACTION_CANCEL){
            aiming=false;cancelAutoDrop();return true;
        }
        return true;
    }
}
