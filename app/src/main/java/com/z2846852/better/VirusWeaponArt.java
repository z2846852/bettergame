package com.z2846852.better;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import java.io.IOException;
import java.io.InputStream;

/**
 * Secondary-weapon silhouettes and the bundled original diffraction-stamp atlas.
 * This layer stays below enemy sprites, health, and danger warnings. Only the
 * simulation-provided lane/field edge gets a continuous hard outline.
 * No radial flash, per-frame bitmap decode, or particle allocation.
 */
final class VirusWeaponArt {
    static final String ATLAS="virus/spectacle/weapon/weapon-stamps-v1.png";
    static final int CELL=96;
    private static final int SPECTRA=9;
    private static final int[] INK={0,0xAA7BFF,0xFFA940,0x42E9F3,0xFFD16D,0x9D77FF,0x75D6FF,0xF182C6,0x61E3AC,0xD8ABFF};
    private static final int[] CORE={0,0xE3D3FF,0xFFF2D6,0xD9FFFF,0xFFF6B8,0xE7DBFF,0xE8F9FF,0xFFE6F4,0xD7FFED,0xFAEAFF};
    private static final float PI=(float)Math.PI, TAU=PI*2;
    private static volatile Bitmap cached;
    private final Bitmap atlas;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint light=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final Path outline=new Path(),detail=new Path();
    private final Rect crop=new Rect();
    private final RectF patch=new RectF();

    // Headless test/fallback uses the same procedurally drawn hard silhouettes.
    VirusWeaponArt(){this(null,false);}
    VirusWeaponArt(Context context,boolean useAssets){
        atlas=useAssets&&context!=null?load(context):null;
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
    }

    private static synchronized Bitmap load(Context c){
        if(cached!=null)return cached;
        try(InputStream in=c.getAssets().open(ATLAS)){
            Bitmap image=BitmapFactory.decodeStream(in);
            if(image!=null&&image.getWidth()==CELL*SPECTRA&&image.getHeight()==CELL)cached=image;
        }catch(IOException ignored){
            // A resource-less fixture or older asset pack still has readable effects.
        }
        return cached;
    }

    static boolean owns(int kind){return kind>=VirusModel.FX_SIDE&&kind<=VirusModel.FX_FISSION_POP;}

    private void stroke(int rgb,float a,float width){
        p.setColor((alpha(a)<<24)|(rgb&0xffffff));p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(width);
    }
    private void fill(int rgb,float a){p.setColor((alpha(a)<<24)|(rgb&0xffffff));p.setStyle(Paint.Style.FILL);}
    private static int alpha(float a){return Math.max(0,Math.min(255,(int)a));}
    private static float cos(float a){return (float)Math.cos(a);}
    private static float sin(float a){return (float)Math.sin(a);}
    private static float ease(float t){return t*(2-t);}
    private void arc(Canvas c,float x,float y,float r,float start,float sweep){
        if(r>0)c.drawArc(x-r,y-r,x+r,y+r,start,sweep,false,p);
    }
    private static void ray(Path path,float x,float y,float a,float r0,float r1){
        float dx=cos(a),dy=sin(a);path.moveTo(x+dx*r0,y+dy*r0);path.lineTo(x+dx*r1,y+dy*r1);
    }
    private static void kite(Path path,float x,float y,float a,float length,float width){
        float dx=cos(a),dy=sin(a),nx=-dy*width,ny=dx*width;
        path.moveTo(x+dx*length,y+dy*length);path.lineTo(x+nx-dx*length*.36f,y+ny-dy*length*.36f);
        path.lineTo(x-dx*length*.68f,y-dy*length*.68f);
        path.lineTo(x-nx-dx*length*.36f,y-ny-dy*length*.36f);path.close();
    }
    private void stamp(Canvas c,int kind,float x,float y,float width,float height,float angle,float a){
        if(atlas==null||a<2)return;
        int col=(kind-1)*CELL;crop.set(col,0,col+CELL,CELL);
        patch.set(x-width*.5f,y-height*.5f,x+width*.5f,y+height*.5f);light.setAlpha(alpha(a));
        if(angle!=0){c.save();c.rotate(angle,x,y);}
        c.drawBitmap(atlas,crop,patch,light);
        if(angle!=0)c.restore();
    }
    private void pair(Canvas c,Path shape,int kind,float a,float glow,float core){
        stroke(INK[kind],86*a,glow);c.drawPath(shape,p);
        stroke(CORE[kind],226*a,core);c.drawPath(shape,p);
    }

    void draw(Canvas c,VirusModel.Fx f,boolean motion){
        if(!owns(f.kind))return;
        float left=VirusModel.clamp(f.life/f.full,0,1);
        float a=motion?(float)Math.sqrt(left):Math.min(.85f,left*2.4f);
        float t=motion?1-left:.24f;
        if(a<=.015f)return;
        if(f.kind>=VirusModel.FX_MISSILE_POP){
            impact(c,f,t,a,f.kind==VirusModel.FX_FISSION_POP,motion);return;
        }
        int k=f.kind-VirusModel.FX_SIDE+1;
        switch(k){
            case VirusModel.LASER:laser(c,f,t,a,motion);break;
            case VirusModel.CHAIN:chain(c,f,t,a,motion);break;
            case VirusModel.GRAVITY:gravity(c,f,t,a,motion);break;
            case VirusModel.FROST:frost(c,f,t,a,motion);break;
            case VirusModel.BLADE:blade(c,f,t,a,motion);break;
            default:muzzle(c,f,k,t,a,motion);
        }
    }

    private void muzzle(Canvas c,VirusModel.Fx f,int k,float t,float a,boolean motion){
        float x=f.x,y=f.y,u=ease(t);
        outline.reset();detail.reset();
        if(motion)stamp(c,k,x,y-19-15*u,83+35*u,64+32*u,0,105*a);
        if(k==VirusModel.TURRET){
            for(int j=-2;j<=2;j++){
                if(j==0)continue;
                float xx=x+j*13,yy=y-7*u;
                outline.moveTo(xx-5,yy+8);outline.lineTo(xx-5,yy-4);outline.lineTo(xx,yy-9);
                outline.lineTo(xx+5,yy-4);outline.lineTo(xx+5,yy+8);
                ray(detail,xx,yy,-PI*.5f,11,20+12*u);
                if(motion)kite(detail,xx,yy-26-10*u,-PI*.5f,4,2);
            }
            pair(c,outline,k,a,7,2.35f);
            stroke(INK[k],152*a,1.8f);c.drawPath(detail,p);return;
        }
        boolean rocket=k==VirusModel.MISSILE,split=k==VirusModel.FISSION;
        int count=rocket?2:motion?3:2;
        for(int j=-count;j<=count;j++){
            float angle=-PI*.5f+j*(rocket?.142f:split?.235f:.225f);
            float sx=x+(rocket?j*6.7f:0),d0=7+9*u;
            float d1=(rocket?29:split?29:41)+(rocket?27:36)*u-Math.abs(j)*2.1f;
            ray(outline,sx,y,angle,d0,d1);
            float dx=cos(angle),dy=sin(angle);
            float xx=sx+dx*d1,yy=y+dy*d1;
            if(split){
                ray(detail,xx,yy,angle+.55f,0,7+5*u);
                ray(detail,xx,yy,angle-.55f,0,7+5*u);
            }else if(motion){
                kite(detail,xx+dx*7,yy+dy*7,angle,rocket?5:6,rocket?2:2.7f);
            }
        }
        pair(c,outline,k,a,rocket?9:8,rocket?3:2.35f);
        if(split){stroke(INK[k],185*a,2.2f);c.drawPath(detail,p);}
        else if(motion){fill(CORE[k],166*a);c.drawPath(detail,p);}
        if(!rocket){
            stroke(INK[k],168*a,2.25f);arc(c,x,y,22+34*u,209,123);
            if(motion){stroke(CORE[k],110*a,1.35f);arc(c,x,y,31+39*u,230,83);}
        }
    }

    private void laser(Canvas c,VirusModel.Fx f,float t,float a,boolean motion){
        final int k=VirusModel.LASER;
        float x=f.x,y=f.y,far=Math.max(44,Math.min(y,f.y2));
        if(far>=y)return;
        float ap=Math.max(1,f.size);
        // True hit lane is fixed to the simulation endpoints from frame one.
        fill(INK[k],motion?42*a:24*a);c.drawRect(x-ap,far,x+ap,y,p);
        stroke(INK[k],motion?135*a:97*a,1.65f);
        c.drawLine(x-ap,far,x-ap,y,p);c.drawLine(x+ap,far,x+ap,y,p);
        outline.reset();outline.moveTo(x,far);outline.lineTo(x,y);
        pair(c,outline,k,a,Math.min(14,ap*1.4f),motion?4.2f:3);
        if(!motion)return;
        stamp(c,k,x,y-8,91+28*t,68+27*t,0,114*a);
        detail.reset();
        float len=y-far;
        for(int j=0;j<6;j++){
            float yy=far+len*((j/6f+.88f*t)%1);
            for(int side=-1;side<=1;side+=2){
                float xx=x+side*(ap-3);if(yy>far+5&&yy<y-8){
                    detail.moveTo(xx,yy-5);detail.lineTo(xx-side*5,yy);detail.lineTo(xx,yy+7);
                }
            }
        }
        stroke(CORE[k],143*a,1.65f);c.drawPath(detail,p);
    }

    private void chain(Canvas c,VirusModel.Fx f,float t,float a,boolean motion){
        final int k=VirusModel.CHAIN;
        float dx=f.x2-f.x,dy=f.y2-f.y,len=(float)Math.hypot(dx,dy);
        if(len<1)return;
        float nx=-dy/len,ny=dx/len,amp=Math.min(len*.13f,motion?12:6),az=f.angle*.017453293f;
        outline.reset();detail.reset();outline.moveTo(f.x,f.y);
        int n=motion?8:5;
        for(int i=1;i<n;i++){
            float q=(float)i/n,sgn=i%2==0?-1:1;
            float wiggle=sgn*amp*(.73f+.25f*sin(az+i*.65f+1.9f*t));
            float x=f.x+dx*q+nx*wiggle,y=f.y+dy*q+ny*wiggle;
            outline.lineTo(x,y);
            // Forks return to the same strand, not to imaginary enemy targets.
            if(motion&&(i%2==0)){
                float end=q+.086f;
                detail.moveTo(x,y);detail.lineTo(x+dx*.036f-nx*sgn*amp*.8f,y+dy*.036f-ny*sgn*amp*.8f);
                detail.lineTo(f.x+dx*end,f.y+dy*end);
            }
        }
        outline.lineTo(f.x2,f.y2);pair(c,outline,k,a,10,2.8f);
        if(motion){
            stroke(INK[k],191*a,1.95f);c.drawPath(detail,p);
            stamp(c,k,f.x2,f.y2,60+22*t,60+22*t,f.angle*.35f,119*a);
            stroke(CORE[k],205*a,2.3f);arc(c,f.x2,f.y2,14+15*t,33,78);arc(c,f.x2,f.y2,14+15*t,213,92);
        }
    }

    private void gravity(Canvas c,VirusModel.Fx f,float t,float a,boolean motion){
        final int k=VirusModel.GRAVITY;
        float x=f.x,y=f.y,r=f.size*.5f,spin=motion?f.angle-93*t:15;
        fill(0x30215D,58*a);c.drawCircle(x,y,r*.47f,p);
        if(motion)stamp(c,k,x,y,r*1.86f,r*1.86f,spin*.52f,122*a);
        stroke(INK[k],136*a,1.6f);c.drawCircle(x,y,r,p);
        for(int j=0;j<3;j++){
            float ring=r*(.30f+.234f*j),angle=spin+j*48;
            stroke(INK[k],77*a,6-j);arc(c,x,y,ring,angle,135);arc(c,x,y,ring,angle+174,110);
            stroke(j==0?CORE[k]:INK[k],(201-25*j)*a,j==0?2.6f:1.8f);
            arc(c,x,y,ring,angle+10,115);arc(c,x,y,ring,angle+187,85);
        }
        if(motion){
            detail.reset();
            for(int j=0;j<7;j++){
                float q=(.35f+t*.63f+j*.139f)%1,ang=j*TAU/7+spin*.017453293f+q*.7f;
                float d=r*(.83f-.60f*q);
                kite(detail,x+cos(ang)*d,y+sin(ang)*d,ang+2.5f,4.7f-2*q,1.8f);
            }
            fill(CORE[k],179*a);c.drawPath(detail,p);
        }
    }

    private void frost(Canvas c,VirusModel.Fx f,float t,float a,boolean motion){
        final int k=VirusModel.FROST;
        float x=f.x,y=f.y,r=f.size*.5f,inside=r*(.72f+.19f*ease(t));
        // Damage and slow are immediate. Exactly the same outer radius in both modes.
        fill(INK[k],(motion?29:18)*a);c.drawCircle(x,y,r,p);
        if(motion)stamp(c,k,x,y,r*1.78f,r*1.78f,0,129*a);
        stroke(INK[k],154*a,1.8f);c.drawCircle(x,y,r,p);
        outline.reset();detail.reset();
        for(int j=0;j<6;j++){
            float az=-PI*.5f+j*TAU/6,dx=cos(az),dy=sin(az);
            ray(outline,x,y,az,r*.26f,inside);
            float xx=x+dx*inside*.69f,yy=y+dy*inside*.69f;
            ray(outline,xx,yy,az-.64f,0,r*.15f);ray(outline,xx,yy,az+.64f,0,r*.15f);
            if(motion)kite(detail,x+dx*(r-6),y+dy*(r-6),az,4.6f,2.3f);
        }
        pair(c,outline,k,a,6,2);
        if(motion){fill(CORE[k],194*a);c.drawPath(detail,p);}
    }

    private void blade(Canvas c,VirusModel.Fx f,float t,float a,boolean motion){
        final int k=VirusModel.BLADE;
        float x=f.x,y=f.y,r=f.size*.5f,b=motion?f.angle+140*t:-151;
        if(motion)stamp(c,k,x,y,r*1.75f,r*1.75f,b,111*a);
        detail.reset();
        for(int j=0;j<3;j++){
            float az=b+120*j;
            // Outward edge never outgrows the true circular strike.
            stroke(INK[k],93*a,motion?10:7);arc(c,x,y,r-6,az,93);
            stroke(CORE[k],229*a,motion?3.6f:2.7f);arc(c,x,y,r-3,az+17,74);
            if(motion){
                stroke(INK[k],146*a,1.65f);arc(c,x,y,r-14,az+10,63);
                float tip=(az+87)*.017453293f;
                kite(detail,x+cos(tip)*(r-7),y+sin(tip)*(r-7),tip+PI*.5f,5.2f,2.1f);
            }
        }
        if(motion){fill(CORE[k],208*a);c.drawPath(detail,p);}
    }

    private void impact(Canvas c,VirusModel.Fx f,float t,float a,boolean split,boolean motion){
        final int k=split?VirusModel.FISSION:VirusModel.MISSILE;
        float x=f.x,y=f.y,r=f.size*(.38f+.47f*ease(t));
        if(motion)stamp(c,k,x,y,r*2.17f,r*2.17f,f.angle*.31f,149*a);
        outline.reset();detail.reset();
        if(split){
            for(int j=0;j<3;j++){
                float az=-PI*.5f+j*TAU/3;
                float xx=x+cos(az)*r*.83f,yy=y+sin(az)*r*.83f;
                ray(outline,xx,yy,az+.55f,-2,9);ray(outline,xx,yy,az-.55f,-2,9);
                if(motion)kite(detail,xx+cos(az)*7,yy+sin(az)*7,az,5,2.3f);
            }
            pair(c,outline,k,a,8,2.8f);
        }else{
            stroke(INK[k],117*a,8);arc(c,x,y,r,20,131);arc(c,x,y,r,200,131);
            stroke(CORE[k],225*a,3);arc(c,x,y,r-1,29,111);arc(c,x,y,r-1,209,111);
            if(motion)for(int j=0;j<7;j++){
                float az=f.angle*.017453293f+j*TAU/7;
                kite(detail,x+cos(az)*(r+3),y+sin(az)*(r+3),az,4.5f,2);
            }
        }
        if(motion){fill(CORE[k],186*a);c.drawPath(detail,p);}
    }

    /** A short type-specific exhaust, behind its actual projectile sprite. */
    void trail(Canvas c,VirusModel.Shot s,float dx,float dy,boolean motion){
        int k=s.kind;
        if(k<VirusModel.SPREAD||k>VirusModel.TURRET)return;
        boolean rocket=k==VirusModel.MISSILE;
        float t=rocket?46:k==VirusModel.FISSION?28:k==VirusModel.TURRET?23:24;
        if(!motion)t*=.60f;
        stroke(INK[k],rocket?112:79,rocket?8:5);
        c.drawLine(s.x,s.y,s.x-dx*t,s.y-dy*t,p);
        stroke(CORE[k],173,rocket?2.8f:2);
        c.drawLine(s.x,s.y,s.x-dx*t*.61f,s.y-dy*t*.61f,p);
        if(!motion||!(rocket||k==VirusModel.FISSION||k==VirusModel.TURRET))return;
        detail.reset();
        float nx=-dy*(rocket?4:3),ny=dx*(rocket?4:3),q=rocket?19:7;
        float x=s.x-dx*q,y=s.y-dy*q;
        detail.moveTo(x+nx,y+ny);detail.lineTo(x-dx*(rocket?12:7),y-dy*(rocket?12:7));
        detail.lineTo(x-nx,y-ny);stroke(INK[k],153,1.8f);c.drawPath(detail,p);
    }
}
