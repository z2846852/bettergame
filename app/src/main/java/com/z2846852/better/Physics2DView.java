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
    public interface MergeListener {
        void onMerge(int mergedValue,int combo);
        default void onSpecial(int kind){}
        default void onTrialChanged(){}
        default void onTrialFinished(int mode,boolean won,int shots){}
    }
    private MergeListener mergeListener;
    public void setMergeListener(MergeListener listener){mergeListener=listener;}
    private static final int MAX_BALLS=74;
    private final MergeDangerTimer dangerTimer=new MergeDangerTimer();
    private final MergeTrial trial=new MergeTrial();
    private static final class Ball {
        float x,y,vx,vy,r;int value;float age;
        boolean pinned=false;float pinX,pinY;Rack rack;
        Ball(float x,float y,float vx,float vy,float r,int value){
            this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.r=r;this.value=value;
        }
    }
    /** A falling rigid hex assembly. All mounted balls follow its six
     *  positions; they can level up but are never detached.
     */
    private static final class Rack {
        float x,y,vy;boolean landed;
        final Ball[] slots=new Ball[6];
        Rack(float x,float y){this.x=x;this.y=y;}
    }
    private static final class FloatingLabel {
        final float x,y;final int color;final String text;
        float elapsed;
        FloatingLabel(float x,float y,String text,int color){
            this.x=x;this.y=y;this.text=text;this.color=color;
        }
    }
    private static final class Spark {
        float x,y,life,dx,dy;int color;
        Spark(float x,float y,float dx,float dy,int color){
            this.x=x;this.y=y;this.dx=dx;this.dy=dy;this.color=color;life=0.48f;
        }
    }
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final ArrayList<Ball> balls=new ArrayList<>();
    private final ArrayList<Rack> racks=new ArrayList<>();
    private final ArrayList<FloatingLabel> labels=new ArrayList<>();
    private final ArrayList<Spark> sparks=new ArrayList<>();
    private final Random random=new Random(2781);
    private final int[] palette={0xFF64DCE2,0xFF75B9FE,0xFFAF9AFB,0xFFE59DED,
            0xFFFFA78C,0xFFFFC57D,0xFFFFDF78,0xFF93E8AA,0xFF76E6D9,0xFFFF899F};
    private boolean paused=false,over=false,tiltEnabled=true,aiming=false;
    private boolean blockersOn=false,rackOn=false;
    private final MergeDropCadence dropCadence=new MergeDropCadence();
    private int score=0,best=0,highest=2,next=2,combo=0;
    private float tilt=0,aimX=0,left,top,right,bottom,warningLine,mergeFlash=0;
    private float chainWindow=0,mergeX=0,mergeY=0;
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
        balls.clear();racks.clear();labels.clear();sparks.clear();score=0;highest=2;combo=0;
        dropCadence.cancel();
        dangerTimer.reset();mergeFlash=0;chainWindow=0;
        trial.reset(trial.mode);
        if(getHeight()>0)bottom=getHeight()-d(trial.enabled()?205:155);
        if(trial.enabled())random.setSeed(2781+trial.mode);
        over=false;endReason="";aimX=(left+right)*.5f;next=trial.enabled()?trial.current():pick();last=0;accumulator=0;
        if(right-left>d(140)){
            // A small initial stack makes the first second playable.
            int[] preset=trial.starts();
            for(int i=0;i<4;i++){
                int v=trial.enabled()?preset[i]:i%2==0?2:4;float r=radius(v);
                float x=trial.enabled()?left+(right-left)*(.16f+.225f*i):left+d(56+i*52);
                balls.add(new Ball(x,bottom-r-d(2),0,0,r,v));
                if(trial.enabled())highest=Math.max(highest,v);
            }
        }
        trialChanged();invalidate();
    }
    public void startTrial(int mode){trial.reset(mode);reset();}
    public int trialMode(){return trial.mode;}
    public boolean trialFinished(){return trial.finished();}
    public boolean trialSwapUsed(){return trial.swapUsed();}
    public boolean tryTrialSwap(){
        if(paused||over||!trial.swap())return false;
        next=trial.current();trialChanged();invalidate();return true;
    }
    private void trialChanged(){if(mergeListener!=null)mergeListener.onTrialChanged();}
    public void setObstacles(boolean inertBalls,boolean hexRack){
        if(blockersOn==inertBalls&&rackOn==hexRack)return;
        blockersOn=inertBalls;rackOn=hexRack;reset();
    }
    public boolean obstaclesOn(){return blockersOn;}
    public boolean rackOn(){return rackOn;}
    public int rackCount(){return racks.size();}
    private void dropRack(float center){
        final float orbit=d(52);
        Rack rack=new Rack(clamp(center,left+d(78),right-d(78)),top+d(110));
        int[] initial={2,4,8,16,4,2};
        for(int i=0;i<6;i++){
            Ball mounted=new Ball(rack.x,rack.y,0,0,radius(initial[i]),initial[i]);
            mounted.pinned=true;mounted.rack=rack;
            rack.slots[i]=mounted;
            balls.add(mounted);
        }
        racks.add(rack);
        updateRackSlots(rack);
    }
    private void updateRackSlots(Rack rack){
        for(int i=0;i<6;i++){
            double angle=Math.PI*i/3-Math.PI/2;
            Ball slot=rack.slots[i];
            slot.pinX=rack.x+(float)Math.cos(angle)*d(52);
            slot.pinY=rack.y+(float)Math.sin(angle)*d(52);
            slot.x=slot.pinX;slot.y=slot.pinY;
            slot.vx=slot.vy=0;
        }
    }
    private boolean allSlotsComplete(Rack rack){
        int[] v=new int[6];
        for(int i=0;i<6;i++)v[i]=rack.slots[i].value;
        return MergeSpecialRules.isRackComplete(v);
    }
    private void label(float x,float y,String text,int color){
        labels.add(new FloatingLabel(x,y,text,color));
        if(labels.size()>26)labels.remove(0);
    }
    public void beginAutoDrop(){dropCadence.press();invalidate();}
    public void endAutoDrop(){
        if(dropCadence.release()>0)drop();
        invalidate();
    }
    public void cancelAutoDrop(){dropCadence.cancel();}
    private int pick(){
        // Both are dropped from the same chute as ordinary numeric balls.
        // One active rigid hex assembly at a time avoids impossible overlap.
        if(rackOn&&racks.isEmpty()&&random.nextInt(17)==0)return -1;
        if(blockersOn&&random.nextInt(6)==0)return 0;
        return MergeRules.SPAWN[random.nextInt(MergeRules.SPAWN.length)];
    }
    public void setPaused(boolean x){paused=x;if(x){aiming=false;dropCadence.cancel();}last=0;accumulator=0;invalidate();}
    public boolean toggleGravity(){tiltEnabled=!tiltEnabled;invalidate();return tiltEnabled;}
    public void setTilt(float value){tilt=clamp(value,-1,1);}
    public String gameStatus(){return over?(trial.phase==MergeTrial.WON?"试炼达成":"游戏结束")+" · "+endReason:"正在合成";}
    public int score(){return score;}
    public int highest(){return highest;}
    public float dangerRemaining(){return dangerTimer.remaining();}
    public boolean dangerActive(){return dangerTimer.elapsed()>0;}
    private float radius(int value){
        if(value==-1)return d(58);
        if(value==0)return d(22);
        return (float)(d(15)*MergeRules.radiusScale(value));
    }
    public void addRandom(){drop();}
    public void drop(){
        if(over||paused||right-left<d(80))return;
        // Rapid taps are legal, even when the spawn location overlaps
        // another ball. The physics/merge solver resolves the contact.
        // The capacity is a performance limit, NOT an instant-loss rule.
        if(balls.size()>=MAX_BALLS||(trial.enabled()&&!trial.canDrop()))return;
        int type=next;
        float r=radius(type),x=clamp(aimX,left+r+1,right-r-1),y=top+d(45);
        if(type==-1)dropRack(x);
        else balls.add(new Ball(x,y,(random.nextFloat()-.5f)*d(20),0,r,type));
        if(trial.enabled()){trial.consume();next=trial.current();trialChanged();}
        else next=pick();
        invalidate();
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
        if(value<=0)return value==0?0xFF647887:0xFFC89868;
        int exponent=Integer.numberOfTrailingZeros(value);
        return palette[Math.min(palette.length-1,Math.max(0,exponent-1))];
    }
    private void tick(float dt){
        for(int i=dropCadence.step(dt);i>0;i--)drop();
        chainWindow=Math.max(0,chainWindow-dt);
        for(int j=labels.size()-1;j>=0;j--){
            FloatingLabel label=labels.get(j);
            label.elapsed+=dt;
            if(label.elapsed>=MergeFloatAnimation.LENGTH)labels.remove(j);
        }
        for(Rack rack:racks){
            if(!rack.landed){
                rack.vy=Math.min(d(480),rack.vy+d(530)*dt);
                rack.y+=rack.vy*dt;
                if(rack.y>=bottom-d(78)){
                    rack.y=bottom-d(78);rack.vy=0;rack.landed=true;
                }
            }
            updateRackSlots(rack);
        }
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
                    // A standalone 1024 neutralizes one numberless ball.
                    // Rack-mounted 1024s are not expendable.
                    if(MergeSpecialRules.neutralizes(
                            a.value,b.value,a.pinned,b.pinned)){
                        balls.remove(j);balls.remove(i);
                        score+=256;best=Math.max(best,score);
                        label((a.x+b.x)*.5f,(a.y+b.y)*.5f,
                                "障碍清除 +256",0xFFFFDA8C);
                        sparkle(a.x,a.y,0xFFFFB780);
                        if(mergeListener!=null)mergeListener.onSpecial(1);
                        merged=true;break;
                    }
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
                        mergeX=fx;mergeY=fy;
                        label(fx,fy,"+"+(added+bonus)+
                                (combo>1?"  连锁×"+combo:""),
                                combo>=3?0xFFFFDF95:0xFFDCFFEE);
                        sparkle(fx,fy,color(newValue));
                        if(mergeListener!=null)mergeListener.onMerge(newValue,combo);
                        Rack holding=keeper.rack;
                        if(holding!=null && allSlotsComplete(holding)){
                            for(Ball mounted:holding.slots)balls.remove(mounted);
                            racks.remove(holding);
                            score+=6144;best=Math.max(best,score);
                            label(holding.x,holding.y,"六星合一 +6144",
                                    0xFFFFDE83);
                            sparkle(holding.x,holding.y,0xFFFFE78C);
                            if(mergeListener!=null)mergeListener.onSpecial(2);
                        }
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
        if(trial.enabled()){
            boolean quiet=true;
            if(trial.phase==MergeTrial.SETTLING){
                for(Ball b:balls)if(!b.pinned&&(b.age<.95f||Math.abs(b.vy)>d(42)||Math.abs(b.vx)>d(42))){quiet=false;break;}
            }
            trial.tick(highest,quiet,dt);
            if(dangerTimer.expired())trial.danger();
            if(trial.finished()){
                over=true;dropCadence.cancel();
                boolean won=trial.phase==MergeTrial.WON;
                endReason=won?"用 "+trial.used+" 球合成 "+MergeTrial.objective(trial.mode):
                        dangerTimer.expired()?"越过危险线":"投球用完，目标未达";
                if(mergeListener!=null)mergeListener.onTrialFinished(trial.mode,won,trial.used);
                trialChanged();
            }
        }else if(dangerTimer.expired()){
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
            while(!over&&accumulator>=1f/120&&steps++<9){tick(1f/120);accumulator-=1f/120;}
        }
        canvas.drawColor(Ui.BG);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(Ui.PANEL);
        canvas.drawRoundRect(left,top,right,bottom,d(14),d(14),paint);
        for(int k=0;k<12;k++){
            float y=top+(bottom-top)*k/12;
            paint.setColor(0x1234BDD4);paint.setStrokeWidth(d(1));
            canvas.drawLine(left,y,right,y,paint);
        }
        paint.setColor(dangerActive()?0xFFFF575A:0xCCF4A468);
        paint.setStrokeWidth(d(2));
        for(float x=left;x<right;x+=d(12))canvas.drawLine(x,warningLine,Math.min(x+d(6),right),warningLine,paint);
        paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        paint.setTextAlign(Paint.Align.LEFT);paint.setTextSize(d(14));
        paint.setColor(Color.WHITE);
        String header=trial.enabled()?MergeTrial.name(trial.mode)+" · 目标 "+MergeTrial.objective(trial.mode)+" · 剩 "+(MergeTrial.budget(trial.mode)-trial.used)+" 球":"分数  "+score;
        canvas.drawText(header,left+d(8),top-d(41),paint);
        paint.setTextSize(d(12));paint.setColor(0xFFB3D7DF);
        String queue=trial.enabled()?(trial.finished()?"本局结束":trial.canDrop()?"将投 "+next+(trial.queued()>0?" → "+trial.queued():""):"等待落稳"):"下一个 "+(next==-1?"六角架":next==0?"无数字":next);
        canvas.drawText("最大 "+highest+"   ·   "+queue,left+d(9),top-d(21),paint);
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
        for(Rack rack:racks){
            Path hex=new Path();
            for(int i=0;i<6;i++){
                Ball mounted=rack.slots[i];
                if(i==0)hex.moveTo(mounted.x,mounted.y);
                else hex.lineTo(mounted.x,mounted.y);
            }
            hex.close();
            paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(d(5));
            paint.setColor(0xFFD4A56C);canvas.drawPath(hex,paint);
            paint.setStyle(Paint.Style.FILL);paint.setColor(0xC9444E60);
            canvas.drawCircle(rack.x,rack.y,d(13),paint);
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
            canvas.drawText(b.value==0?"×":""+b.value,b.x,b.y+d(4),paint);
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
        // Concurrent PPT-style upward-ease-and-fade, never a one-frame pop.
        for(FloatingLabel tag:labels){
            float alpha=MergeFloatAnimation.alpha(tag.elapsed);
            float easeY=MergeFloatAnimation.offset(tag.elapsed,d(84));
            float scale=MergeFloatAnimation.scale(tag.elapsed);
            paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            paint.setTextAlign(Paint.Align.CENTER);
            paint.setTextSize(d(17)*scale);
            paint.setColor(((int)(alpha*255)<<24)|(tag.color&0xFFFFFF));
            canvas.drawText(tag.text,tag.x,tag.y+easeY,paint);
        }
        if(!over&&(!trial.enabled()||trial.canDrop())){
            float rad=radius(next);
            paint.setColor(0x55FFFFFF);paint.setStrokeWidth(d(1));
            for(float y=top+d(50);y<bottom;y+=d(18))canvas.drawLine(aimX,y,aimX,Math.min(y+d(8),bottom),paint);
            if(next==-1){
                paint.setColor(0xFFD4AB74);
                Path preview=new Path();
                for(int i=0;i<6;i++){
                    double a=i*Math.PI/3-Math.PI/2;
                    float x=aimX+(float)Math.cos(a)*d(21);
                    float y=top+d(48)+(float)Math.sin(a)*d(21);
                    if(i==0)preview.moveTo(x,y);else preview.lineTo(x,y);
                }
                preview.close();canvas.drawPath(preview,paint);
            }else{
                paint.setColor(color(next));canvas.drawCircle(aimX,top+d(48),rad,paint);
            }
            paint.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);paint.setTextSize(d(12));
            paint.setTextAlign(Paint.Align.CENTER);paint.setColor(0xFF102330);
            canvas.drawText(next==-1?"六角架":next==0?"×":""+next,
                    aimX,top+d(52),paint);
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
            canvas.drawText(trial.phase==MergeTrial.WON?"试炼达成":trial.enabled()?"再试一局":"游戏结束",getWidth()*.5f,getHeight()*.43f,paint);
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
            if(!over&&(!trial.enabled()||trial.canDrop())&&event.getY()>=top-d(12)&&event.getY()<=bottom){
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
