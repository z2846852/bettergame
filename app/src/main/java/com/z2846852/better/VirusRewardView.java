package com.z2846852.better;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;
import android.view.animation.DecelerateInterpolator;

/** Cancellable, purely visual reward reveal; currency has already been committed. */
final class VirusRewardView extends View {
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final int reward,balance; private final android.graphics.Bitmap coin,crate; private final android.graphics.RectF dst=new android.graphics.RectF();
    private float progress;
    private ValueAnimator animator;
    VirusRewardView(Context c,int reward,int balance){super(c);this.reward=reward;this.balance=balance;coin=VirusArt.bitmap(c,R.drawable.virus_pack_star,96);crate=VirusArt.bitmap(c,R.drawable.virus_crate,128);}
    void play(){stop();if(android.os.Build.VERSION.SDK_INT>=26&&!ValueAnimator.areAnimatorsEnabled()){progress=1;invalidate();return;}animator=ValueAnimator.ofFloat(0,1);animator.setDuration(850);animator.setInterpolator(new DecelerateInterpolator());animator.addUpdateListener(a->{progress=(Float)a.getAnimatedValue();invalidate();});animator.start();}
    void stop(){if(animator!=null){animator.cancel();animator=null;}}
    @Override protected void onDetachedFromWindow(){stop();super.onDetachedFromWindow();}
    @Override protected void onDraw(Canvas c){super.onDraw(c);float w=getWidth(),h=getHeight(),d=getResources().getDisplayMetrics().density;
        p.setColor(0xFF0D172A);c.drawRoundRect(0,0,w,h,12*d,12*d,p);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(d);p.setColor(0xFF46526C);c.drawRoundRect(.5f*d,.5f*d,w-.5f*d,h-.5f*d,12*d,12*d,p);p.setStyle(Paint.Style.FILL);p.setColor(Ui.GOLD);p.setTextAlign(Paint.Align.CENTER);p.setTextSize(26*d);p.setFakeBoldText(true);
        c.drawText(reward>0?"+"+Math.round(reward*progress)+" 金币":"补给已入库",w*.5f,h*.30f,p);
        for(int i=0;i<18;i++){float t=Math.max(0,Math.min(1,progress*1.4f-i*.022f));double a=i*2.399963;float x=w*.5f+(float)Math.cos(a)*w*.28f*(1-t),y=h*.49f+(float)Math.sin(a)*h*.25f*(1-t)+h*.30f*t;p.setColor(reward>0?0xFFFFC64F:0xFF85EDE3);p.setAlpha((int)(255*(1-t)));dst.set(x-7*d,y-7*d,x+7*d,y+7*d);c.drawBitmap(coin,null,dst,p);}
        p.setAlpha(255);if(reward==0){float size=50*d;dst.set(w*.5f-size/2,h*.52f-size/2,w*.5f+size/2,h*.52f+size/2);c.drawBitmap(crate,null,dst,p);}p.setColor(0xFFE6F4FF);p.setTextSize(14*d);p.setFakeBoldText(false);long start=Math.max(0L,(long)balance-reward);c.drawText("账户余额 "+(start+Math.round(((long)balance-start)*progress)),w*.5f,h*.88f,p);
    }
}
