package com.z2846852.better;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.*;
import android.os.Build;
import android.view.View;
import android.view.animation.DecelerateInterpolator;

/** Cancellable visual reward; the currency is already committed. */
final class VirusRewardView extends View {
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF dst=new RectF();private final Path badge=new Path();
    private final int reward,balance;private final Bitmap coin,crate;
    private float progress;private int stars;private ValueAnimator animator;
    VirusRewardView(Context c,int reward,int balance){
        super(c);this.reward=reward;this.balance=balance;
        coin=VirusArt.bitmap(c,R.drawable.virus_pack_star,96);crate=VirusArt.bitmap(c,R.drawable.virus_crate,128);
    }
    int balance(){return balance;}
    void setStars(int earned){
        stars=earned;
        setContentDescription((earned>0?earned+" 星，":"")+"获得 "+reward+" 金币，余额 "+balance);
        badge.reset();
        for(int i=0;i<10;i++){
            double angle=i*Math.PI/5-Math.PI/2;float r=i%2==0?1:.52f;
            float x=(float)Math.cos(angle)*r,y=(float)Math.sin(angle)*r;
            if(i==0)badge.moveTo(x,y);else badge.lineTo(x,y);
        }
        badge.close();
    }
    void finishReveal(){stop();progress=1;invalidate();}
    void play(){
        stop();if(Build.VERSION.SDK_INT>=26&&!ValueAnimator.areAnimatorsEnabled()){progress=1;invalidate();return;}
        animator=ValueAnimator.ofFloat(0,1);animator.setDuration(850);animator.setInterpolator(new DecelerateInterpolator());
        animator.addUpdateListener(a->{progress=(float)a.getAnimatedValue();invalidate();});animator.start();
    }
    void stop(){if(animator!=null){animator.cancel();animator=null;}}
    @Override protected void onDetachedFromWindow(){stop();super.onDetachedFromWindow();}
    private void drawStars(Canvas c,float w,float h,float d){
        for(int i=0;i<3;i++){
            float t=Math.min(1,Math.max(0,(progress-i*.23f)*2.1f));boolean earned=i<stars;
            float scale=(i==1?16:13)*d*(1+(earned?.30f:0)*(float)Math.sin(t*Math.PI));
            c.save();c.translate(w*.5f+(i-1)*38*d,h*.46f);c.scale(scale,scale);
            p.setStyle(Paint.Style.FILL);p.setColor(0xff313f5c);c.drawPath(badge,p);
            if(earned){
                p.setColor(0xffffc858);p.setAlpha((int)(255*t));c.drawPath(badge,p);
                p.setStyle(Paint.Style.STROKE);p.setStrokeJoin(Paint.Join.ROUND);p.setStrokeWidth(.1f);
                p.setColor(0xffffefb8);p.setAlpha((int)(255*t));c.drawPath(badge,p);
            }
            c.restore();
        }
        p.setStyle(Paint.Style.FILL);p.setColor(0xffbcdeff);p.setTextSize(12*d);p.setFakeBoldText(false);
        c.drawText(stars==3?"无伤通关":stars==2?"未复活   ·   不掉盾再得一星":"已通关   ·   不复活再得一星",w*.5f,h*.72f,p);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);float w=getWidth(),h=getHeight(),d=getResources().getDisplayMetrics().density;
        p.setColor(0xff0d172a);c.drawRoundRect(0,0,w,h,12*d,12*d,p);p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(d);p.setColor(0xff46526c);c.drawRoundRect(.5f*d,.5f*d,w-.5f*d,h-.5f*d,12*d,12*d,p);
        p.setStyle(Paint.Style.FILL);p.setColor(Ui.GOLD);p.setTextAlign(Paint.Align.CENTER);p.setTextSize(26*d);p.setFakeBoldText(true);
        boolean crateReward=getContentDescription()==null&&reward==0;
        c.drawText(crateReward?"补给已入库":"+"+Math.round(reward*(double)progress)+" 金币",w*.5f,h*(stars>0?.24f:.3f),p);
        for(int i=0;i<18;i++){
            float t=Math.max(0,Math.min(1,progress*1.4f-i*.022f));double a=i*2.399963;
            float x=w*.5f+(float)Math.cos(a)*w*.28f*(1-t),y=h*.49f+(float)Math.sin(a)*h*.25f*(1-t)+h*.30f*t;
            p.setColor(reward>0?0xffffc64f:0xff85ede3);p.setAlpha((int)(255*(1-t)));dst.set(x-7*d,y-7*d,x+7*d,y+7*d);c.drawBitmap(coin,null,dst,p);
        }
        p.setAlpha(255);
        if(stars>0)drawStars(c,w,h,d);
        else if(!crateReward){p.setColor(0xffafb6d8);p.setTextSize(13*d);p.setFakeBoldText(false);c.drawText("本局收益已保留",w*.5f,h*.57f,p);}
        if(crateReward){float s=50*d;dst.set(w*.5f-s/2,h*.52f-s/2,w*.5f+s/2,h*.52f+s/2);c.drawBitmap(crate,null,dst,p);}
        p.setColor(0xffe6f4ff);p.setTextSize(14*d);p.setFakeBoldText(false);
        long start=Math.max(0L,(long)balance-reward);
        c.drawText("账户余额 "+(start+Math.round((balance-start)*(double)progress)),w*.5f,h*.88f,p);
    }
}
