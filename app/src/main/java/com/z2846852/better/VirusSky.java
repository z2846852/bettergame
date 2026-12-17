package com.z2846852.better;

import android.graphics.*;
import java.util.Random;

/** Painted once on entry. The camera, traffic and engine ribbons are the moving layers. */
final class VirusSky {
    private static final int[] DEEP={0xff293e89,0xff9a3f66,0xff573d94,0xff106578,0xff852f74};
    private static final int[] EDGE={0xff46dcfa,0xffffac54,0xffc6a4ff,0xff4bfbb2,0xffff88bf};
    private static final int[] SUN={0xffffaa93,0xffffdc89,0xff72caff,0xfff7ffab,0xffacb6ff};
    private static final int[] INK={0xff080f27,0xff1a1128,0xff110e2a,0xff041b2b,0xff180e2e};
    private static final int[] REEDS={0xff253975,0xff77334d,0xff442d70,0xff0d5366,0xff5b3262};
    private static final Shader.TileMode EDGE_MODE=Shader.TileMode.CLAMP;
    private static final int VIOLET=0xff8276ff;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final Path path=new Path();
    private final RectF out=new RectF();
    private final float[] wakeX=new float[13], wakeY=new float[13];
    private float lastT=-1;
    private Bitmap sky;
    private int zone=-1,seed=-1;
    private static int alpha(int color,int value){return (value<<24)|(color&0xffffff);}
    private void fill(int color){p.setShader(null);p.setStyle(Paint.Style.FILL);p.setColor(color);}
    private void line(int color,float width){fill(color);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(width);}
    private void aura(Canvas c,float x,float y,float w,float h,int color){
        c.save();c.translate(x,y);c.scale(w,h);fill(0xffffffff);
        p.setShader(new RadialGradient(0,0,1,color,alpha(color,0),EDGE_MODE));
        c.drawCircle(0,0,1,p);c.restore();
    }
    private void star(Canvas c,float x,float y,float radius,int ink){
        line(alpha(ink,65),radius*.9f);c.drawPoint(x,y,p);
        line(ink,.58f);c.drawLine(x-radius,y,x+radius,y,p);c.drawLine(x,y-radius*1.65f,x,y+radius*1.65f,p);
        fill(Color.WHITE);c.drawCircle(x,y,radius*.2f,p);
    }
    private void paint(int level){
        int z=VirusOrbit.chapter(level);
        zone=z;seed=level;
        Random rng=new Random(level*7131L);
        if(sky==null)sky=Bitmap.createBitmap(792,1200,Bitmap.Config.ARGB_8888);
        Canvas c=new Canvas(sky);c.scale(2,2);
        fill(0xffffffff);
        p.setShader(new LinearGradient(0,0,0,600,
            new int[]{0xff050b21,INK[z],0xff101836,DEEP[z],INK[z]},
            new float[]{0,.4f,.62f,.87f,1},EDGE_MODE));
        c.drawRect(0,0,396,600,p);
        // Wind-blown bands of translucent stardust. Never touch the simulation RNG.
        float ridge=level%2==1?285:175;
        for(int i=0;i<70;i++){
            float x=rng.nextFloat()*396,y=ridge-x*.42f+(rng.nextFloat()-.5f)*80;
            aura(c,x,y,rng.nextFloat()*75+22,rng.nextFloat()*43+8,
                alpha(i%3==0?EDGE[z]:VIOLET,8+rng.nextInt(22)));
        }
        for(int i=0;i<620;i++){
            float x=rng.nextFloat()*396,y=rng.nextFloat()*530;
            if(i<12)star(c,x,y,1.2f+rng.nextFloat()*2.7f,alpha(i%2==0?EDGE[z]:SUN[z],165));
            else{fill(alpha(i%4==0?EDGE[z]:0xffffffff,28+rng.nextInt(124)));c.drawCircle(x,y,.17f+rng.nextFloat()*.61f,p);}
        }
        float sunX=70+((level-1)%5)*61;
        aura(c,sunX,510,260,168,alpha(SUN[z],113));
        aura(c,sunX,515,188,53,alpha(SUN[z],139));
        fill(alpha(SUN[z],192));c.drawCircle(sunX,515,22,p);
        line(alpha(SUN[z],127),1);c.drawCircle(sunX,515,26,p);
        for(int i=0;i<44;i++){
            float x=rng.nextFloat()*396,y=457+rng.nextFloat()*58;
            line(alpha(SUN[z],20+rng.nextInt(50)),rng.nextFloat()*2);
            c.drawLine(x-30*rng.nextFloat(),y,x+56*rng.nextFloat(),y,p);
        }
        for(int j=0;j<3;j++){
            float base=535+j*33;
            int rock=j==0?REEDS[z]:j==1?INK[z]:0xff060c1b;
            for(int i=-2;i<44;i++){
                float x=i*10f, h=7+rng.nextFloat()*23+Math.abs(x-195)*.13f;
                if(z==0||z==2||z==3){
                    float peak=base-h+(float)Math.cos(x*.033+j)*16;
                    path.rewind();path.moveTo(x-40,base+22);path.lineTo(x-20,peak+16);
                    path.lineTo(x-11,peak+13);path.lineTo(x,peak);path.lineTo(x+12,peak+6);
                    path.lineTo(x+36,base+22);path.close();
                    fill(rock);c.drawPath(path,p);
                    path.rewind();path.moveTo(x,peak);path.lineTo(x+17,peak+8+h*.35f);
                    path.lineTo(x+12,peak+h*.3f);path.lineTo(x+12,peak+h*.4f);path.close();
                    fill(alpha(EDGE[z],j==0?52:24));c.drawPath(path,p);
                    if(z==3)for(int branch=0;branch<4;branch++){
                        fill(rock);c.drawCircle(x+branch*4,peak+rng.nextFloat()*7,7,p);
                    }
                }else{
                    float w=7+rng.nextFloat()*14;
                    fill(rock);c.drawRect(x,base-h,x+w,base+22,p);
                    if(i%3==0){c.drawRect(x+3,base-h-5,x+w-3,base-h,p);line(rock,1);c.drawLine(x+5,base-h-18,x+5,base-h,p);}
                    for(int k=0;k<12;k++){
                        fill(alpha(i%3==0?EDGE[z]:SUN[z],52+rng.nextInt(56)));
                        float px=x+2+k%3*3,py=base-h+3+k/3*4;
                        if(px<x+w-1&&rng.nextBoolean())c.drawRect(px,py,px+1,py+1.4f,p);
                    }
                }
            }
        }
        fill(0xffffffff);p.setShader(new LinearGradient(0,413,0,590,0x00101a29,0x6b040922,EDGE_MODE));
        c.drawRect(0,413,396,600,p);
    }
    void draw(Canvas c,VirusModel m,boolean animate){
        if(seed!=m.level)paint(m.level);
        float dx=animate?(m.shipX-180)*.080f:0;
        out.set(-18-dx,0,378-dx,600);
        fill(0xffffffff);c.drawBitmap(sky,null,out,p);
        if(animate){
            for(int i=0;i<6;i++){
                float t=(m.time*.26f+i*.161f)%1;
                if(t>.16f)continue;
                float x=425-t*3150,y=49+(i*79)%260+t*1130;
                line(alpha(EDGE[zone],68),1.15f);c.drawLine(x,y,x+65,y-23,p);
                line(0x8ceaffff,.87f);c.drawLine(x,y,x+18,y-6,p);
                fill(0xffddffff);c.drawCircle(x,y,1.2f,p);
            }
        }
    }
    void wake(Canvas c,VirusModel m,boolean motion,float tilt){
        float x=m.shipX,y=m.shipY+12;
        if(lastT<0||m.time<lastT||m.time-lastT>.15f){java.util.Arrays.fill(wakeX,x);java.util.Arrays.fill(wakeY,y);}
        if(m.time-lastT>=.012f){
            System.arraycopy(wakeX,0,wakeX,1,wakeX.length-1);
            System.arraycopy(wakeY,0,wakeY,1,wakeY.length-1);
            wakeX[0]=x;wakeY[0]=y;lastT=m.time;
        }
        int col=m.relay.scatter>0||m.boost>0?0xffff9757:0xff4fcffe;
        p.setStrokeCap(Paint.Cap.ROUND);
        for(int side=-1;side<=1;side+=2){
            float ax=x+side*9-tilt*.24f,ay=y;
            for(int k=1;k<wakeX.length;k++){
                float t=k/13f;
                float bx=(motion?wakeX[k]:x)+side*(9-4*t)-tilt*.75f;
                float by=(motion?wakeY[k]:y)+k*4.7f;
                line(alpha(col,(int)(105*(1-t))),9*(1-t));c.drawLine(ax,ay,bx,by,p);
                line(alpha(0xfff3ffff,(int)(237*(1-t))),2.2f*(1-t));c.drawLine(ax,ay,bx,by,p);
                ax=bx;ay=by;
            }
        }
    }
}
