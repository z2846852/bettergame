package com.z2846852.better;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;

/** The icon, reach and both outcomes live in the playfield; no extra button or modal. */
final class VirusSalvageArt {
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path gem=new Path();
    private static final int MINT=0xff91fadd, AMBER=0xffffc479;
    VirusSalvageArt(){p.setTypeface(Typeface.create("sans-serif-medium",Typeface.BOLD));}
    private void fill(int ink){p.setStyle(Paint.Style.FILL);p.setColor(ink);}
    private void line(int ink,float width){p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(width);p.setColor(ink);}
    void draw(Canvas c,VirusModel m,boolean motion,boolean hints){
        VirusSalvageCore v=m.salvage;
        if(!v.active){
            if(v.feedback<=0||v.lastResult==VirusSalvageCore.NONE)return;
            boolean guard=v.lastResult==VirusSalvageCore.GUARD;
            String result=guard?(v.lastCount>0?"护盾 +1":"相位护盾 3秒"):
                    (v.lastCount>0?"引爆 · 命中 "+v.lastCount:"引爆 · 未命中");
            caption(c,result,guard?m.shipX:v.x,guard?m.shipY-38:v.y-26,guard?MINT:AMBER);
            return;
        }
        float x=v.x,y=v.y;
        boolean target=false;
        for(VirusModel.Virus enemy:m.viruses)if(v.inRange(enemy)){target=true;break;}
        // Deliberately dashed and cool on the inside: an optional object, not an enemy warning.
        line(target?0x95ffd28a:0x5289cbd2,1.15f);
        int rotation=motion?(int)(v.age*8):0;
        for(int i=0;i<6;i++){
            float start=i*60+rotation;
            c.drawArc(x-VirusSalvageCore.BLAST_RADIUS,y-VirusSalvageCore.BLAST_RADIUS,
                    x+VirusSalvageCore.BLAST_RADIUS,y+VirusSalvageCore.BLAST_RADIUS,start,25,false,p);
        }
        fill(0xff0d2631);c.drawCircle(x,y,17,p);
        line(0xcc8ee6dc,2);c.drawCircle(x,y,17,p);
        // Clock arc shrinks rather than flashing as the core expires.
        line(AMBER,2.6f);c.drawArc(x-20,y-20,x+20,y+20,-90,
                360*Math.max(0,1-v.age/VirusSalvageCore.LIFE),false,p);
        gem.rewind();gem.moveTo(x,y-12);gem.lineTo(x+9,y);gem.lineTo(x,y+12);gem.lineTo(x-9,y);gem.close();
        fill(MINT);c.drawPath(gem,p);
        gem.rewind();gem.moveTo(x,y-12);gem.lineTo(x+9,y);gem.lineTo(x,y+12);gem.close();
        fill(AMBER);c.drawPath(gem,p);
        if(hints)caption(c,"点爆破  /  飞近充盾",x,y<95?y+35:y-32,0xffe4fff4);
    }
    private void caption(Canvas c,String label,float x,float baseline,int ink){
        p.setTextSize(12.5f);p.setTextAlign(Paint.Align.CENTER);
        float half=p.measureText(label)*.5f+7;
        x=VirusModel.clamp(x,half+3,VirusModel.W-half-3);baseline=VirusModel.clamp(baseline,57,585);
        fill(0xe6102029);c.drawRoundRect(x-half,baseline-14,x+half,baseline+4,6,6,p);
        fill(ink);c.drawText(label,x,baseline,p);
    }
}
