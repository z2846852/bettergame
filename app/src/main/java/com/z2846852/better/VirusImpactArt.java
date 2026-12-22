package com.z2846852.better;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.RadialGradient;
import android.graphics.Shader;

/** Local vector impact kit; combat silhouettes and hazard outlines are drawn over this layer. */
final class VirusImpactArt {
    private static final int ICE=0xFFA2F8FF, MINT=0xFF84F8DE, HONEY=0xFFFFCB77;
    private static final int PEARL=0xFFFFF2CE, VIOLET=0xFFC1A6FF, AMBER=0xFFFFAD82;
    private static final int[] SIGNS={-1,1};
    private final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path cut=new Path();
    private final RadialGradient plasma=new RadialGradient(0,0,1,
            new int[]{0xaafff6db,0x69f3c68d,0x347686e8,0x001b527b},null,Shader.TileMode.CLAMP);
    private final RadialGradient nova=new RadialGradient(0,0,1,
            new int[]{0xf4fff6cb,0xa4ffbe63,0x5eca698a,0x003e4479},null,Shader.TileMode.CLAMP);

    VirusImpactArt(){
        pen.setStrokeCap(Paint.Cap.ROUND);
        pen.setStrokeJoin(Paint.Join.ROUND);
        pen.setTextAlign(Paint.Align.CENTER);
        pen.setTypeface(Typeface.create("sans-serif-condensed",Typeface.BOLD));
    }

    static boolean isKill(int kind){
        return kind==VirusModel.FX_BLAST||kind==VirusModel.FX_BOSS_RUPTURE;
    }
    static boolean owns(int kind){return isKill(kind)||kind==VirusModel.FX_SHIELD_BREAK;}
    void under(Canvas c,VirusModel model,boolean motion){
        if(motion)debris(c,model);
        int kills=0;
        boolean shield=false,boss=false;
        for(int i=model.fx.size()-1;i>=0;i--){
            VirusModel.Fx f=model.fx.get(i);
            if(f.kind==VirusModel.FX_SHIELD_BREAK&&!shield){shield(c,f,motion);shield=true;}
            else if(f.kind==VirusModel.FX_BOSS_RUPTURE&&!boss){rupture(c,f,motion,true);boss=true;}
            else if(f.kind==VirusModel.FX_BLAST&&kills<7){rupture(c,f,motion,false);kills++;}
        }
        int hits=0;
        for(int i=model.viruses.size()-1;i>=0&&hits<8;i--){
            VirusModel.Virus v=model.viruses.get(i);
            if(v.flash<=0||v.y<43)continue;
            contact(c,v,motion);
            hits++;
        }
    }

    private void debris(Canvas c,VirusModel model){
        // Only the newest accents are worth painting; a barrage has a bounded cost.
        for(int i=model.bursts.size()-1,stop=Math.max(0,i-71);i>=stop;i--){
            VirusModel.Burst b=model.bursts.get(i);
            float life=b.life/b.full;
            pen(b.color,119*life,Math.max(1,b.r*.52f*life));
            c.drawLine(b.x,b.y,b.x-b.vx*.035f,b.y-b.vy*.035f,pen);
            pen(b.color,119*life,0);
            c.drawCircle(b.x,b.y,b.r*.69f*life,pen);
        }
    }

    private void contact(Canvas c,VirusModel.Virus v,boolean motion){
        float p=clamp(1-v.flash/.055f),a=1-p*.75f;
        float r=v.r+Math.max(8,v.r*.23f)+(motion?p*5:0);
        int ink=v.shield>0?ICE:PEARL;
        // Open two-sided cuts cannot be mistaken for the closed red lock-on marking.
        pen(ink,142*a,1.75f);
        arc(c,v.x,v.y,r,10,31);arc(c,v.x,v.y,r,190,31);
        pen(v.color,99*a,4.4f);
        arc(c,v.x,v.y,r+2,45,17);arc(c,v.x,v.y,r+2,225,17);
        if(motion){
            pen(PEARL,151*a,1.4f);
            c.drawLine(v.x+r*.66f,v.y+r*.66f,v.x+r*.99f,v.y+r*.99f,pen);
            c.drawLine(v.x-r*.66f,v.y-r*.66f,v.x-r*.99f,v.y-r*.99f,pen);
        }
    }

    private void rupture(Canvas c,VirusModel.Fx f,boolean motion,boolean boss){
        float p=phase(f),q=motion?ease(p):.47f;
        float opacity=fade(p), x=f.x,y=f.y;
        float core=boss?46:Math.max(14,Math.min(35,f.size*.32f));
        float r=core*(.86f+q*(boss?1.42f:1.00f));
        boolean elite=!boss&&f.size>=76f;
        int accent=boss?HONEY:f.color, sectors=boss?6:elite?5:4;
        float rot=boss?-90:18+(f.angle%35);
        // A localized luminous core becomes a crown of ejecta, then a thin shock ring.
        // It never recolors the whole board or disguises the red danger circle.
        float bloom=core*(boss?1.85f:1.17f)*(1f+.51f*q);
        c.save();c.translate(x,y);c.scale(bloom,bloom*(boss?.83f:.78f));
        pen(0xffffffff,220*(1-p)*(1-p),0);pen.setShader(boss?nova:plasma);
        c.drawCircle(0,0,1,pen);pen.setShader(null);c.restore();
        if(motion){
            int petals=boss?11:elite?7:5;
            for(int i=0;i<petals;i++){
                float a=rad(rot+i*360f/petals),dx=cos(a),dy=sin(a),twist=(i%2==0?1:-1);
                float near=core*(.25f+.52f*q);
                float tip=core*(.56f+(boss?1.31f:1.04f)*q)*(1+(i%3)*.10f);
                float width=core*(boss?.20f:.15f)*(1-p);
                cut.rewind();cut.moveTo(x+near*dx-width*dy,y+near*dy+width*dx);
                cut.quadTo(x+(tip*.70f)*dx-width*dy*twist,y+(tip*.70f)*dy+width*dx*twist,
                        x+tip*dx,y+tip*dy);
                cut.lineTo(x+near*dx+width*.36f*dy,y+near*dy-width*.36f*dx);cut.close();
                pen(i%3==0?PEARL:accent,(boss?174:147)*opacity,0);c.drawPath(cut,pen);
            }
        }
        for(int i=0;i<sectors;i++){
            float angle=rot+i*360f/sectors;
            pen(accent,(boss?54:48)*opacity,boss?8:4);
            arc(c,x,y,r,angle-12,boss?30:26);
            pen(boss?PEARL:accent,(boss?210:155)*opacity,boss?2.7f:1.8f);
            arc(c,x,y,r,angle-13,boss?28:23);
            if(boss||elite){
                pen(boss?VIOLET:accent,133*opacity,1.2f);
                arc(c,x,y,r+(boss?11:7),angle+20,boss?34:22);
            }
            diamond(c,x,y,angle,r+(boss?17:6),boss?5:3.5f,boss?3:2,PEARL,(boss?196:131)*opacity);
        }
        if(!motion)return;
        int shards=boss?18:elite?12:7;
        for(int i=0;i<shards;i++){
            float angle=rot+i*137.508f;
            float d=core*(.46f+q*(1.10f+(i%4)*.24f));
            float span=(boss?8.5f:5.5f)*(1-p*.65f);
            diamond(c,x,y,angle,d,span,span*.36f,i%4==0?PEARL:i%3==0?VIOLET:accent,(i%3==0?182:122)*opacity);
        }
    }

    private void shield(Canvas c,VirusModel.Fx f,boolean motion){
        float p=phase(f),q=motion?ease(p):.33f,fade=fade(p);
        float r=28+15*q;
        for(int i=0;i<6;i++){
            // Six disconnected glass plates rather than an intact protection ring.
            float turn=i*60f-90, a=r+(i%2==0?10:4)*q;
            float t1=rad(turn-24),t2=rad(turn-7),t3=rad(turn+4),t4=rad(turn+22);
            cut.reset();
            cut.moveTo(f.x+cos(t1)*a,f.y+sin(t1)*a);
            cut.lineTo(f.x+cos(t2)*(a+2),f.y+sin(t2)*(a+2));
            cut.lineTo(f.x+cos(t3)*(a+6),f.y+sin(t3)*(a+6));
            cut.lineTo(f.x+cos(t4)*a,f.y+sin(t4)*a);
            // The broken pane itself is translucent; it cannot look like a still-active dome.
            cut.lineTo(f.x+cos(t3)*(a-4),f.y+sin(t3)*(a-4));
            cut.lineTo(f.x+cos(t2)*(a-7),f.y+sin(t2)*(a-7));cut.close();
            pen(i%2==0?ICE:VIOLET,106*fade,0);c.drawPath(cut,pen);
            pen(ICE,54*fade,4.4f);c.drawPath(cut,pen);
            pen(ICE,222*fade,2.6f);c.drawPath(cut,pen);
            diamond(c,f.x,f.y,turn+8,a+12,motion?6.5f:3.4f,2.1f,VIOLET,160*fade);
        }
    }

    void thrust(Canvas c,float x,float y,float p){
        // Two staggered ribbons; never covers the entire playfield with white.
        float strength=1-p;
        for(int side:SIGNS){
            float length=55+p*107;
            cut.reset();
            cut.moveTo(x+side*8,y+10);cut.lineTo(x+side*15,y+43);
            cut.lineTo(x+side*24,y+length);cut.lineTo(x+side*8,y+length*.71f);
            cut.lineTo(x+side*3,y+23);cut.close();
            pen(MINT,109*strength,0);c.drawPath(cut,pen);
            pen(ICE,194*strength,1.6f);
            c.drawLine(x+side*8,y+17,x+side*22,y+length*.74f,pen);
        }
        pen(PEARL,212*strength,2.6f);
        c.drawLine(x,y+12,x,y+40+p*65,pen);
    }

    void outage(Canvas c,float x,float y,float p,boolean motion){
        float q=motion?ease(p):.45f;
        for(int i=0;i<4;i++){
            float angle=45+i*90;
            diamond(c,x,y,angle,31+q*40,6,3.5f,AMBER,225*(1-.62f*p));
            pen(AMBER,173*(1-p*.6f),2);
            arc(c,x,y,24+q*31,angle-14,26);
        }
    }

    void ceremony(Canvas c,boolean won,String failure,float elapsed,boolean motion){
        float progress=clamp((elapsed-.24f)/.36f);
        float shown=motion?ease(progress):1;
        if(shown<.01f)return;
        int tint=won?HONEY:AMBER, edge=won?MINT:AMBER;
        float y=285+(motion?(1-shown)*12:0),half=143;
        cut.reset();
        cut.moveTo(180-half+16,y-62);cut.lineTo(180+half-16,y-62);
        cut.lineTo(180+half,y-46);cut.lineTo(180+half,y+48);
        cut.lineTo(180+half-16,y+64);cut.lineTo(180-half+16,y+64);
        cut.lineTo(180-half,y+48);cut.lineTo(180-half,y-46);cut.close();
        pen(0xFF111E36,224*shown,0);c.drawPath(cut,pen);
        pen(tint,75*shown,1.25f);c.drawPath(cut,pen);
        for(int side:SIGNS){
            pen(edge,210*shown,2.2f);
            c.drawLine(180+side*(half-7),y-34,180+side*(half-7),y-8,pen);
            c.drawLine(180+side*(half-7),y+11,180+side*(half-7),y+34,pen);
            pen(tint,166*shown,1.2f);
            c.drawLine(180+side*58,y-30,180+side*99,y-30,pen);
            c.drawLine(180+side*62,y+45,180+side*92,y+45,pen);
            diamond(c,180,y-30,side<0?180:0,106,3.4f,2.1f,tint,223*shown);
        }
        pen(tint,224*shown,1.6f);
        arc(c,180,y-31,22,-162,132);arc(c,180,y-31,22,18,132);
        diamond(c,180,y-31,-90,0,13,9,edge,247*shown);
        diamond(c,180,y-31,-90,0,7,4.5f,PEARL,243*shown);
        label(c,won?"航道已清空":"信号中断",180,y+18,31,PEARL,255*shown);
        label(c,won?"航 道 安 全  /  SECTOR CLEAR":failure,180,y+49,12,tint,231*shown);
    }

    private void label(Canvas c,String value,float x,float y,float size,int color,float alpha){
        pen(color,alpha,0);pen.setTextSize(size);c.drawText(value,x,y,pen);
    }
    private void diamond(Canvas c,float x,float y,float degrees,float distance,float span,float width,int color,float alpha){
        float a=rad(degrees),dx=cos(a),dy=sin(a);
        float cx=x+distance*dx,cy=y+distance*dy;
        cut.reset();
        cut.moveTo(cx+span*dx,cy+span*dy);cut.lineTo(cx-width*dy,cy+width*dx);
        cut.lineTo(cx-span*.57f*dx,cy-span*.57f*dy);cut.lineTo(cx+width*dy,cy-width*dx);
        cut.close();
        pen(color,alpha,0);c.drawPath(cut,pen);
    }
    private void arc(Canvas c,float x,float y,float r,float start,float sweep){
        c.drawArc(x-r,y-r,x+r,y+r,start,sweep,false,pen);
    }
    private void pen(int rgb,float alpha,float width){
        pen.setColor(rgb);
        pen.setAlpha((int)Math.max(0,Math.min(255,alpha)));
        pen.setStyle(width>0?Paint.Style.STROKE:Paint.Style.FILL);
        if(width>0)pen.setStrokeWidth(width);
    }
    private static float rad(float angle){return angle*(float)Math.PI/180;}
    private static float cos(float angle){return (float)Math.cos(angle);}
    private static float sin(float angle){return (float)Math.sin(angle);}
    private static float phase(VirusModel.Fx f){return clamp(1-f.life/f.full);}
    private static float ease(float v){return v*(2-v);}
    private static float fade(float v){return 1-v*v;}
    private static float clamp(float v){return Math.max(0,Math.min(1,v));}
}
