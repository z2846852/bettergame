package com.z2846852.better;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;

/** The inner circle is the danger area; the outer timer collapses onto it. */
final class VirusPulse {
    private static final Typeface CUE_FONT=Typeface.create("sans-serif-condensed",Typeface.BOLD);
    private VirusPulse() {}
    static void draw(Canvas c,VirusModel.Hazard h,Paint brush){draw(c,h,brush,12,1.5f,2.6f);}
    static void draw(Canvas c,VirusModel.Hazard h,Paint brush,float fontSize,float rimStroke,float timerStroke){
        float left=Math.max(0,h.delay)/h.lead;
        boolean firing=h.delay<=0;
        c.save();c.translate(h.x,h.y);
        brush.setShader(null);brush.setStyle(Paint.Style.FILL);brush.setColor(firing?0xCAFF6257:0x46FF365C);
        c.drawCircle(0,0,h.r,brush);
        brush.setStyle(Paint.Style.STROKE);brush.setStrokeWidth(rimStroke);brush.setColor(firing?0xFFFFEAA1:0xFFFF667E);
        c.drawCircle(0,0,h.r,brush);
        if(!firing){
            float outer=h.r+left*20;
            brush.setStrokeWidth(timerStroke);brush.setColor(0xFFFFE7AB);
            for(int i=0;i<4;i++){
                c.drawArc(-outer,-outer,outer,outer,-32,64,false,brush);
                c.drawLine(h.r-4,0,h.r+5,0,brush);c.rotate(90);
            }
            if(h.r>=30){
                String cue=h.counterPulse?"闪出圈 · 可反击":"快闪开";
                brush.setTypeface(CUE_FONT);
                brush.setTextSize(fontSize);
                fontSize*=Math.min(1,334/Math.max(1,brush.measureText(cue)+fontSize*1.06f));
                brush.setTextSize(fontSize);
                float half=brush.measureText(cue)*.5f+fontSize*.53f;
                float halfHeight=Math.max(10,fontSize*.70f);
                float x=Math.max(half+3-h.x,Math.min(357-half-h.x,0));
                float margin=halfHeight+11;
                float above=h.y-h.r-margin;
                float y=(above-halfHeight>=44?above:Math.min(600-halfHeight-2,h.y+h.r+margin))-h.y;
                brush.setStyle(Paint.Style.FILL);brush.setColor(0xE4871634);
                c.drawRoundRect(x-half,y-halfHeight,x+half,y+halfHeight,9,9,brush);
                brush.setTextAlign(Paint.Align.CENTER);brush.setColor(0xFFFFE7AB);
                c.drawText(cue,x,y+fontSize*.33f,brush);
            }
        }else c.drawCircle(0,0,h.r*Math.max(0,h.life/.24f),brush);
        c.restore();brush.setStyle(Paint.Style.FILL);
    }
}
