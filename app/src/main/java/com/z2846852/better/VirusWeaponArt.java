package com.z2846852.better;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;

/**
 * The signature of each equipped weapon follows its actual source, trajectory and
 * impact. Draw this on the floor layer: never paint into HUD or over enemy warnings.
 * No translucent full-screen layer and no per-frame bitmap or particle allocation.
 */
final class VirusWeaponArt {
    private static final int[] INK={0,0xC6A3FF,0xFFAC56,0x71E9F9,0xFFE089,
            0xB1A1FF,0xA6DDFF,0xFF9D82,0x83E8BD,0xD7AFF7};
    private static final float PI=(float)Math.PI;
    private static final float TAU=PI*2f;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path=new Path();

    VirusWeaponArt(){
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
    }

    static boolean owns(int kind){
        return kind>=VirusModel.FX_SIDE && kind<=VirusModel.FX_FISSION_POP;
    }

    private void stroke(int rgb,float alpha,float width){
        p.setColor((Math.max(0,Math.min(255,(int)alpha))<<24)|(rgb&0xFFFFFF));
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(width);
    }

    private void fill(int rgb,float alpha){
        p.setColor((Math.max(0,Math.min(255,(int)alpha))<<24)|(rgb&0xFFFFFF));
        p.setStyle(Paint.Style.FILL);
    }

    private void arc(Canvas c,float x,float y,float r,float start,float sweep){
        c.drawArc(x-r,y-r,x+r,y+r,start,sweep,false,p);
    }

    private static float cos(float a){return (float)Math.cos(a);}
    private static float sin(float a){return (float)Math.sin(a);}
    private void ray(Canvas c,float x,float y,float a,float r0,float r1){
        float dx=cos(a),dy=sin(a);
        c.drawLine(x+dx*r0,y+dy*r0,x+dx*r1,y+dy*r1,p);
    }

    void draw(Canvas c,VirusModel.Fx f,boolean motion){
        float left=VirusModel.clamp(f.life/f.full,0,1);
        float phase=1-left;
        float fade=motion?(float)Math.sqrt(left):Math.min(.74f,left*2.6f);
        float anim=motion?phase:.22f;
        if(fade<=.01f)return;
        int which=f.kind-VirusModel.FX_SIDE+1;
        if(which==VirusModel.LASER){laser(c,f,anim,fade,motion);return;}
        if(which==VirusModel.CHAIN){chain(c,f,anim,fade,motion);return;}
        if(which==VirusModel.GRAVITY){gravity(c,f,anim,fade,motion);return;}
        if(which==VirusModel.FROST){frost(c,f,anim,fade,motion);return;}
        if(which==VirusModel.BLADE){blade(c,f,anim,fade,motion);return;}
        if(f.kind>=VirusModel.FX_MISSILE_POP){
            impact(c,f,anim,fade,f.kind==VirusModel.FX_FISSION_POP,motion);return;
        }
        if(which>=VirusModel.SPREAD&&which<=VirusModel.TURRET)
            muzzle(c,f,which,anim,fade,motion);
    }

    private void muzzle(Canvas c,VirusModel.Fx f,int kind,float t,float a,boolean motion){
        float x=f.x,y=f.y;
        int rgb=INK[kind];
        if(kind==VirusModel.TURRET){
            for(int j=-2;j<=2;j++){
                if(j==0)continue;
                float xx=x+j*13,yy=y-6*t;
                stroke(rgb,152*a,2);
                path.reset();
                path.moveTo(xx-4,yy+5);path.lineTo(xx-4,yy-2);path.lineTo(xx,yy-6);
                path.lineTo(xx+4,yy-2);path.lineTo(xx+4,yy+5);
                c.drawPath(path,p);
                if(motion){stroke(rgb,68*a,4);c.drawLine(xx,yy-9,xx,yy-19-6*t,p);}
            }
            return;
        }
        boolean missile=kind==VirusModel.MISSILE,fission=kind==VirusModel.FISSION;
        // A brief launch silhouette, intentionally behind the actual shot sprites.
        int n=missile?2:fission?3:3;
        float pitch=missile?.18f:fission?.22f:.28f;
        for(int i=-n;i<=n;i++){
            float angle=-PI*.5f+i*pitch, sx=x+(missile?i*6:0);
            float d0=6+10*t,d1=(fission?19:missile?15:28)+22*t;
            stroke(rgb,43*a,missile?7:5);ray(c,sx,y,angle,d0,d1);
            stroke(rgb,171*a,missile?2.8f:1.6f);ray(c,sx,y,angle,d0+2,d1-2);
            if(fission&&motion){
                float ax=x+cos(angle)*d1,ay=y+sin(angle)*d1;
                stroke(rgb,140*a,1.5f);
                ray(c,ax,ay,angle-.49f,0,6);
                ray(c,ax,ay,angle+.49f,0,6);
            }
        }
        if(!missile){
            stroke(rgb,105*a,1.35f);
            arc(c,x,y,20+34*t,211,118);
        }
    }

    private void laser(Canvas c,VirusModel.Fx f,float t,float a,boolean motion){
        float x=f.x,y=f.y,far=Math.max(44,Math.min(y,f.y2));
        float top=motion?y+(far-y)*Math.min(1,.37f+t*7.2f):far;
        if(top>=y)return;
        // Faint sheath marks the 30-unit lane; the bright centre remains a narrow accent.
        float aperture=Math.max(1,f.size);
        fill(INK[VirusModel.LASER],31*a);
        c.drawRect(x-aperture,top,x+aperture,y,p);
        stroke(INK[VirusModel.LASER],104*a,8);c.drawLine(x,top,x,y,p);
        stroke(0xD7FAFF,228*a,2.6f);c.drawLine(x,top,x,y,p);
        if(motion){
            stroke(INK[VirusModel.LASER],100*a,1);
            for(int i=-1;i<=1;i+=2){
                float xx=x+(7+aperture*.28f)*i;
                for(int j=0;j<4;j++){
                    float yy=top+(y-top)*((j*.25f+.95f*t)%1f);
                    c.drawLine(xx,yy,xx,Math.min(y,yy+15+6*i),p);
                }
            }
        }
    }

    private void chain(Canvas c,VirusModel.Fx f,float t,float a,boolean motion){
        float dx=f.x2-f.x,dy=f.y2-f.y;
        float len=(float)Math.hypot(dx,dy);
        if(len<1)return;
        float nx=-dy/len,ny=dx/len;
        path.reset();path.moveTo(f.x,f.y);
        int segments=motion?7:5;
        float phase=motion?f.angle*.01745f+t*3.4f:0;
        for(int i=1;i<segments;i++){
            float pos=(float)i/segments;
            float skew=(i%2==0?-1:1)*(3.5f+3*sin(phase+i*.8f));
            path.lineTo(f.x+dx*pos+nx*skew,f.y+dy*pos+ny*skew);
        }
        path.lineTo(f.x2,f.y2);
        stroke(INK[VirusModel.CHAIN],65*a,7);c.drawPath(path,p);
        stroke(0xFFF3BE,225*a,1.9f);c.drawPath(path,p);
        if(motion){
            stroke(INK[VirusModel.CHAIN],148*a,1.6f);
            float az=f.angle*.01745f;
            for(int i=0;i<4;i++) ray(c,f.x2,f.y2,az+i*1.57f,5,10+7*t);
        }
    }

    private void gravity(Canvas c,VirusModel.Fx f,float t,float a,boolean motion){
        float x=f.x,y=f.y,r=f.size*.5f;
        float base=motion?f.angle-121*t:15;
        int rgb=INK[VirusModel.GRAVITY];
        fill(0x574499,43*a);c.drawCircle(x,y,r*.34f,p);
        for(int i=0;i<3;i++){
            stroke(rgb,(i==0?140:80)*a,i==0?2.4f:1.6f);
            arc(c,x,y,r*(.25f+i*.29f),base+i*60,136-i*19);
            arc(c,x,y,r*(.25f+i*.29f),base+181+i*60,92-i*6);
        }
        if(motion){
            for(int i=0;i<5;i++){
                float q=(.31f+t*.94f+i*.19f)%1f;
                float az=i*1.2566f+base*.01745f+q*.61f;
                stroke(rgb,154*a*(1-q*.38f),2);
                ray(c,x,y,az,r*(.16f+.69f*(1-q)),r*(.26f+.72f*(1-q)));
            }
        }
        stroke(0xDDD1FF,160*a,1.5f);c.drawCircle(x,y,6+6*(1-t),p);
    }

    private void frost(Canvas c,VirusModel.Fx f,float t,float a,boolean motion){
        float x=f.x,y=f.y,r0=f.size*.5f,r=r0*(.53f+.47f*Math.min(1,t*2.65f));
        int rgb=INK[VirusModel.FROST];
        // The freeze is applied immediately; its edge must be visible even without motion.
        fill(rgb,15*a);c.drawCircle(x,y,r,p);
        stroke(rgb,134*a,1.5f);c.drawCircle(x,y,r0,p);
        stroke(rgb,157*a,1.8f);
        for(int i=0;i<6;i++){
            float az=-PI*.5f+i*TAU/6, xx=cos(az),yy=sin(az);
            arc(c,x,y,r,i*60+8,41);
            ray(c,x,y,az,r*.30f,r*.68f);
            if(motion||i%2==0){
                float sx=x+xx*r*.53f,sy=y+yy*r*.53f;
                ray(c,sx,sy,az-.57f,0,r*.15f);
                ray(c,sx,sy,az+.57f,0,r*.15f);
            }
        }
    }

    private void blade(Canvas c,VirusModel.Fx f,float t,float a,boolean motion){
        float x=f.x,y=f.y,r=f.size*.5f*(.73f+.27f*Math.min(1,t*3.8f));
        float base=motion?f.angle+128*t:-155;
        int rgb=INK[VirusModel.BLADE];
        for(int i=0;i<3;i++){
            float angle=base+120*i;
            stroke(rgb,66*a,7.5f);arc(c,x,y,r,angle,61);
            stroke(0xFBEAFF,212*a,2.2f);arc(c,x,y,r,angle+14,46);
            if(motion){stroke(rgb,114*a,1.4f);arc(c,x,y,r-8,angle+19,35);}
        }
    }

    private void impact(Canvas c,VirusModel.Fx f,float t,float a,boolean split,boolean motion){
        float x=f.x,y=f.y,r=f.size*(.22f+.49f*t);
        int rgb=INK[split?VirusModel.FISSION:VirusModel.MISSILE];
        stroke(rgb,146*a,split?1.8f:3);
        if(split){
            for(int i=0;i<3;i++){
                float az=-PI*.5f+i*TAU/3;
                float xx=x+cos(az)*r,yy=y+sin(az)*r;
                ray(c,xx,yy,az+.55f,0,7);
                ray(c,xx,yy,az-.55f,0,7);
            }
        }else{
            arc(c,x,y,r,12,136);arc(c,x,y,r,193,146);
        }
        if(motion){
            stroke(rgb,131*a,1.8f);
            for(int i=0;i<6;i++)ray(c,x,y,f.angle*.01745f+i*TAU/6,r+2,r+8);
        }
    }

    /** Adds a short, directional signature, never a large cover on an active hazard. */
    void trail(Canvas c,VirusModel.Shot s,float dx,float dy,boolean motion){
        int kind=s.kind;
        if(kind<VirusModel.SPREAD||kind>VirusModel.TURRET)return;
        int rgb=INK[kind];
        float t=kind==VirusModel.MISSILE?34:kind==VirusModel.FISSION?22:18;
        if(!motion)t*=.46f;
        stroke(rgb,kind==VirusModel.MISSILE?93:66,kind==VirusModel.MISSILE?6:4);
        c.drawLine(s.x,s.y,s.x-dx*t,s.y-dy*t,p);
        stroke(rgb,199,1.8f);
        c.drawLine(s.x,s.y,s.x-dx*t*.51f,s.y-dy*t*.51f,p);
        if(!motion)return;
        if(kind==VirusModel.MISSILE){
            stroke(rgb,131,1.5f);
            c.drawLine(s.x-dx*22,s.y-dy*22,s.x-dx*29,s.y-dy*29,p);
        }else if(kind==VirusModel.FISSION||kind==VirusModel.TURRET){
            float nx=-dy*(kind==VirusModel.TURRET?3:4),ny=dx*(kind==VirusModel.TURRET?3:4);
            float xx=s.x-dx*9,yy=s.y-dy*9;
            stroke(rgb,132,1.5f);
            c.drawLine(xx+nx,yy+ny,xx+nx-dx*8,yy+ny-dy*8,p);
            c.drawLine(xx-nx,yy-ny,xx-nx-dx*8,yy-ny-dy*8,p);
        }
    }
}
