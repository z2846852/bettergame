package com.z2846852.better;

import android.graphics.Canvas;
import android.graphics.Paint;

/** The inner circle is the danger area; the outer timer collapses onto it. */
final class VirusPulse {
    private VirusPulse() {}
    static void draw(Canvas c,VirusModel.Hazard h,Paint brush){
        float left=Math.max(0,h.delay)/h.lead;
        boolean firing=h.delay<=0;
        c.save();c.translate(h.x,h.y);
        brush.setShader(null);brush.setStyle(Paint.Style.FILL);brush.setColor(firing?0xCAFF6257:0x46FF365C);
        c.drawCircle(0,0,h.r,brush);
        brush.setStyle(Paint.Style.STROKE);brush.setStrokeWidth(1.5f);brush.setColor(firing?0xFFFFEAA1:0xFFFF667E);
        c.drawCircle(0,0,h.r,brush);
        if(!firing){
            float outer=h.r+left*20;
            brush.setStrokeWidth(2.6f);brush.setColor(0xFFFFE7AB);
            for(int i=0;i<4;i++){
                c.drawArc(-outer,-outer,outer,outer,-32,64,false,brush);
                c.drawLine(h.r-4,0,h.r+5,0,brush);c.rotate(90);
            }
            if(h.r>=30){
                float half=h.counterPulse?59:26;
                float x=Math.max(half+3-h.x,Math.min(357-half-h.x,0));
                float y=h.y-h.r<92?h.r+33:-h.r-33;
                brush.setStyle(Paint.Style.FILL);brush.setColor(0xE4871634);
                c.drawRoundRect(x-half,y-10,x+half,y+10,9,9,brush);
                brush.setTextAlign(Paint.Align.CENTER);brush.setTextSize(12);brush.setColor(0xFFFFE7AB);
                c.drawText(h.counterPulse?"闪出圈 · 可反击":"快闪开",x,y+4,brush);
            }
        }else c.drawCircle(0,0,h.r*Math.max(0,h.life/.24f),brush);
        c.restore();brush.setStyle(Paint.Style.FILL);
    }
}
