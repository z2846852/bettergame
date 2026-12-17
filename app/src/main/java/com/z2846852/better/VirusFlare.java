package com.z2846852.better;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ValueAnimator;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.view.View;
import android.view.ViewGroup;

/** Non-interactive effects overlay. */
final class VirusFlare extends View {
    private final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final String message;private final float unit;private float phase;
    private VirusFlare(ViewGroup host,String message){
        super(host.getContext());this.message=message;unit=getResources().getDisplayMetrics().density;
        pen.setTextAlign(Paint.Align.CENTER);pen.setTypeface(Typeface.DEFAULT_BOLD);pen.setStrokeCap(Paint.Cap.ROUND);
    }
    static void launch(ViewGroup host,String message,boolean animate){
        host.post(()->{
            if(!host.isAttachedToWindow())return;
            VirusFlare layer=new VirusFlare(host,message);layer.layout(0,0,host.getWidth(),host.getHeight());
            host.getOverlay().add(layer);host.announceForAccessibility(message);
            if(!animate){layer.phase=.5f;host.postDelayed(()->host.getOverlay().remove(layer),700);return;}
            ValueAnimator anim=ValueAnimator.ofFloat(0,1);anim.setDuration(980);
            anim.addUpdateListener(value->{layer.phase=(float)value.getAnimatedValue();layer.invalidate();});
            anim.addListener(new AnimatorListenerAdapter(){
                @Override public void onAnimationEnd(Animator a){host.getOverlay().remove(layer);}
            });
            anim.start();
        });
    }
    @Override protected void onDraw(Canvas c){
        c.translate(getWidth()/2f,getHeight()*.42f);c.scale(unit,unit);
        float p=phase;
        for(int i=0;i<30;i++){
            c.rotate(12);float length=(58+(i*31)%60)*p;
            pen.setStrokeWidth(i%4==0?4:2);pen.setColor(i%2==0?0xff75fbee:0xffffe4aa);
            pen.setAlpha((int)(255*(1-p)));c.drawLine(0,length,0,length+21*(1-p),pen);
        }
        pen.setTextSize(19);
        float half=pen.measureText(message)/2+18;int alpha=(int)(Math.min(1,(1-p)*4)*255);
        pen.setColor(0xff0f2643);pen.setAlpha(alpha);c.drawRoundRect(-half,-23,half,20,15,15,pen);
        pen.setColor(0xffffdb94);pen.setAlpha(alpha);c.drawText(message,0,5,pen);
    }
}
