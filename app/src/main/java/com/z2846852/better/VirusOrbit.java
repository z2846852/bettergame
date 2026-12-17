package com.z2846852.better;

import android.content.Context;
import android.graphics.*;
import android.view.View;

/** Original vector artwork, rasterized once per scene. */
final class VirusOrbit {
    static final int[] LIGHT={0xff72f1ff,0xffffb17c,0xffc0a2ff,0xff5ef8c0,0xffff97c8},SHADE={0xff2f66c1,0xff9f384c,0xff6436bb,0xff08788f,0xffae377e};
    private static final int[] TYPES={0xffff628d,0xff60bcff,0xffffb453,0xffab7fff,0xff47e8a5,0xff57e2ff,0xffff7237,0xffffcb59,0xfffa72eb};
    private static final int[] LOBES={8,3,6,5,4,6,9,8,7};
    private static final Shader.TileMode EDGE=Shader.TileMode.CLAMP;
    private static int faint(int color,int alpha){return (color&0xffffff)|(alpha<<24);}
    static int chapter(int stage){return (Math.max(1,stage)-1)/5%LIGHT.length;}
    private static Paint brush(){
        Paint p=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
        p.setStrokeJoin(Paint.Join.ROUND);p.setStrokeCap(Paint.Cap.ROUND);return p;
    }
    private static void fill(Paint p,int ink){p.setShader(null);p.setStyle(Paint.Style.FILL);p.setColor(ink);}
    private static void line(Paint p,int ink,float width){fill(p,ink);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(width);}
    static Bitmap planet(int chapter){
        int rim=LIGHT[chapter],shade=SHADE[chapter];
        Bitmap b=Bitmap.createBitmap(768,520,Bitmap.Config.ARGB_8888);Canvas c=new Canvas(b);
        c.translate(384,260);c.rotate(-24);Paint p=brush();
        p.setShader(new RadialGradient(0,0,259,new int[]{rim,shade,faint(shade,96),faint(shade,0)},new float[]{0,.47f,.70f,1},EDGE));c.drawCircle(0,0,259,p);
        line(p,faint(rim,105),2);c.drawOval(-337,-78,337,78,p);
        line(p,faint(rim,104),17);c.drawOval(-302,-67,302,67,p);
        line(p,faint(shade,150),5);c.drawOval(-269,-58,269,58,p);
        line(p,faint(rim,95),2);c.drawOval(-248,-53,248,53,p);
        fill(p,Color.WHITE);p.setShader(new RadialGradient(-99,-116,301,new int[]{0xfffaffff,rim,shade,0xff14254d,0xff0a1028},new float[]{0,.12f,.35f,.74f,1},EDGE));c.drawCircle(0,0,153,p);
        Path sphere=new Path();sphere.addCircle(0,0,152,Path.Direction.CW);c.save();c.clipPath(sphere);
        for(int i=0;i<24;i++){float y=-142+i*12;line(p,i%4==0?faint(rim,58):faint(0xff07172e,32),i%4==1?11:i%3==2?4:2);c.drawArc(-213,y-77,213,y+19,0,180,false,p);}
        fill(p,0x38030928);c.drawCircle(55,61,171,p);c.restore();
        line(p,faint(rim,136),3);c.drawCircle(0,0,153,p);
        line(p,0xffe6ffff,4);c.drawArc(-153,-153,153,153,172,84,false,p);
        line(p,faint(rim,145),18);c.drawArc(-302,-67,302,67,0,180,false,p);
        line(p,faint(0xffffffff,208),3);c.drawArc(-311,-70,311,70,0,180,false,p);
        line(p,faint(rim,186),2);c.drawArc(-337,-78,337,78,0,180,false,p);
        line(p,faint(rim,100),5);c.drawArc(-269,-58,269,58,0,180,false,p);
        for(int i=0;i<74;i++){
            double a=(i*2.39996)%Math.PI;fill(p,faint(i%3==0?0xffffffff:rim,110+i%4*30));
            c.drawCircle((float)Math.cos(a)*(285+(i*37)%32),(float)Math.sin(a)*(61+(i*41)%12),1+i%3,p);
        }
        fill(p,Color.WHITE);p.setShader(new RadialGradient(-228,-109,37,new int[]{0xfff1ffff,rim,shade,0xff121737},null,EDGE));c.drawCircle(-217,-97,22,p);
        return b;
    }
    static Bitmap germ(int kind,boolean boss){
        int ink=boss?VirusBoss.COLORS[kind]:TYPES[kind],size=boss?240:128;
        Bitmap b=Bitmap.createBitmap(size,size,Bitmap.Config.ARGB_8888);Canvas c=new Canvas(b);
        c.scale(size/200f,size/200f);c.translate(100,100);Paint p=brush();
        int petals=boss?6+kind%4:LOBES[kind];boolean bio=!boss&&(kind==0||kind==4||kind==8);Path fin=new Path();
        if(bio){fin.moveTo(-21,-51);fin.cubicTo(-24,-75,-4,-71,-12,-81);fin.cubicTo(-24,-99,24,-99,12,-81);fin.cubicTo(4,-71,24,-75,21,-51);}
        else if(boss){fin.moveTo(-31,-48);fin.lineTo(-26,-86);fin.lineTo(-11,-77);fin.lineTo(0,-98);fin.lineTo(12,-75);fin.lineTo(27,-85);fin.lineTo(28,-43);}
        else if(kind==2||kind==5){fin.moveTo(-33,-54);fin.lineTo(-39,-72);fin.lineTo(0,-90);fin.lineTo(39,-72);fin.lineTo(33,-54);}
        else{fin.moveTo(-35,-48);fin.quadTo(-8,-67,kind==3?20:0,-98);fin.quadTo(18,-61,35,-48);}
        fin.close();c.save();
        for(int i=0;i<petals;i++){
            line(p,0xff10142e,9);c.drawPath(fin,p);fill(p,ink);c.drawPath(fin,p);
            line(p,faint(0xffffffff,184),3);c.drawPath(fin,p);line(p,0x92302652,6);c.drawLine(-8,-61,1,-77,p);
            if(bio){fill(p,0xffffffff);c.drawCircle(-3,-87,4,p);}
            if(boss){fill(p,0xffffeb94);c.drawCircle(0,-78,5,p);}c.rotate(360f/petals);
        }
        c.restore();fill(p,Color.WHITE);
        p.setShader(new RadialGradient(-29,-48,113,new int[]{0xffffffff,ink,ink,0xff2c183a},new float[]{0,.22f,.54f,1},EDGE));c.drawCircle(0,0,66,p);
        line(p,ink,4);c.drawCircle(0,0,67,p);line(p,0xaaffffff,6);c.drawArc(-59,-59,59,59,195,63,false,p);
        fill(p,0xff11162c);c.drawCircle(0,0,49,p);line(p,faint(0xff06091e,125),4);c.drawCircle(0,0,52,p);
        for(int i=0;i<petals;i++){fill(p,0xd5ffffff);c.drawCircle(0,60,i%2==0?3.7f:2.4f,p);c.rotate(360f/petals);}
        return b;
    }
    static final class Hangar extends View{
        private final Bitmap planet,ship;private final Paint p=brush();private final RectF box=new RectF();
        private final boolean animated;private final int rim;
        private final Shader haze;
        private final Path trail=new Path();
        Hangar(Context context,int level,int skin,boolean pack,boolean animated){
            super(context);this.animated=animated;int biome=chapter(level);rim=LIGHT[biome];planet=planet(biome);
            haze=new RadialGradient(216,61,170,new int[]{SHADE[biome],0xff172c5b,0xff101b36},null,EDGE);
            ship=VirusArt.shipPreview(context,skin,pack);setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }
        @Override protected void onDraw(Canvas c){
            float w=getWidth(),h=getHeight(),u=Math.min(h/140,w/290),t=animated?(android.os.SystemClock.uptimeMillis()%40000)/1000f:0;
            c.save();c.scale(w/290,h/140);fill(p,Color.WHITE);p.setShader(haze);
            c.drawRoundRect(0,0,290,140,13,13,p);
            for(int i=0;i<7;i++){
                float y=57+i*8;
                trail.rewind();trail.moveTo(85,135);
                trail.cubicTo(174,110,169,y,286,y-51);
                line(p,faint(rim,49-i*6),i==0?2:.8f);c.drawPath(trail,p);
            }
            c.restore();
            for(int i=0;i<95;i++){
                float x=((i*93)%311)/311f*w,y=(i*47%149)/149f*h;fill(p,faint(i%2==0?rim:0xffffffff,48+(i*53)%111));
                c.drawCircle(x,y,(i%8==0?1.4f:.6f)*u,p);
            }
            fill(p,Color.WHITE);box.set(w*.75f-180*u,h*.39f-121*u,w*.75f+180*u,h*.39f+121*u);c.drawBitmap(planet,null,box,p);
            float x=w*.76f,y=h*.53f+(float)Math.sin(t*Math.PI*.5f)*4*u;
            c.save();c.translate(x,y);c.rotate(32);c.scale(u,u);
            for(int i=-1;i<=1;i++){
                float a=i*19,tail=78+(float)Math.cos(t*11+i)*8;
                line(p,faint(rim,68),11);c.drawLine(a,25,a,tail+17,p);
                line(p,rim,3);c.drawLine(a,25,a,tail,p);line(p,0xfff1ffff,2);c.drawLine(a,25,a,tail*.72f,p);
            }
            box.set(-65,-65,65,65);fill(p,Color.WHITE);c.drawBitmap(ship,null,box,p);c.restore();
            if(animated&&isShown())postInvalidateDelayed(35);
        }
    }
}
