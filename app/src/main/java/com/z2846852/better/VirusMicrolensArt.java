package com.z2846852.better;

import android.content.Context;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

import java.io.IOException;
import java.io.InputStream;

/** Diegetic depth layer for the glass slide, plus readable appendages on the three specialist actors.
 * Draw-only; no gameplay state, body size, physics, or hitboxes are changed. */
final class VirusMicrolensArt {
    static final String[] FILES={"nautilus","diatom","sea-fan","radiolarian"};
    private static final int[] LIGHT={0xff7cebe1,0xffefc878,0xffffb7bd,0xffb9c1ff};
    private static final int[] DARK={0xff0c2839,0xff282237,0xff231e2c,0xff17213e};
    private static volatile Bitmap[] plates;
    private static boolean loading;
    private final boolean material;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final RectF dst=new RectF();
    private final Path path=new Path();

    VirusMicrolensArt(Context context,boolean material){
        this.material=material;
        p.setStrokeJoin(Paint.Join.ROUND);p.setStrokeCap(Paint.Cap.ROUND);
        if(material)load(context.getApplicationContext().getAssets());
    }
    private static synchronized void load(AssetManager assets){
        if(plates!=null||loading)return;
        loading=true;
        Thread t=new Thread(()->{
            Bitmap[] pack=new Bitmap[FILES.length];
            try {
                for(int i=0;i<pack.length;i++){
                    try(InputStream in=assets.open("virus/microlens/"+FILES[i]+".webp")){
                        pack[i]=BitmapFactory.decodeStream(in);
                    }catch(IOException ignored){/* Legacy installs and missing images remain playable. */}
                }
                plates=pack;
            }finally {synchronized(VirusMicrolensArt.class){loading=false;}}
        },"virus-slide-art");
        t.setDaemon(true);t.start();
    }

    // Consecutive stages never have the same near specimen. The pair is seeded, not random per frame.
    static int nearId(int level,int mode){return Math.floorMod(Math.max(1,level)-1+mode,FILES.length);}
    static int farId(int level,int mode){return (nearId(level,mode)+1+(Math.max(1,level)/4)%2)%FILES.length;}
    private static float sin(float n){return (float)Math.sin(n);}
    private void fill(int color,int alpha){p.setStyle(Paint.Style.FILL);p.setColor(color);p.setAlpha(alpha);}
    private void line(int color,int alpha,float w){fill(color,alpha);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(w);}

    /** World units 360 × 600. The low-contrast near plate stays at the edge, not behind the reticle. */
    void environment(Canvas c,int level,int mode,float shipX,float time,boolean motion){
        if(!material)return;
        Bitmap[] pack=plates;
        if(pack==null)return;
        int near=nearId(level,mode),far=farId(level,mode);
        boolean left=((level+mode)&1)!=0;
        float t=motion?time:0;
        float pan=motion?Math.max(-1,Math.min(1,(180-shipX)/180f)):0;
        float side=left?-1:1;
        plate(c,pack[far],left?336-pan*3:24+pan*3,144+8*sin(t*.11f),148,
                102+side*11*sin(t*.085f),72);
        // Different luminosities compensate for the specimens' different coverage.
        plate(c,pack[near],(left?17:343)+pan*9,382+11*sin(t*.17f),232,
                side*(near==2?31:12)+side*5*sin(t*.14f),near==2?144:132);
        // Suspended organelles orbit only the peripheral bands; never imitate inbound rounds.
        for(int i=0;i<7;i++){
            float x=(i%2==0?15:345)+sin(i*13.1f+t*.15f)*11+pan*2;
            float y=69+(i*89+level*11)%480+sin(t*.20f+i)*6;
            float r=1.4f+i%3;
            line(LIGHT[near],74,r*.28f);c.drawOval(x-r*1.55f,y-r,x+r*1.55f,y+r,p);
            fill(LIGHT[near],79);c.drawCircle(x-r*.36f,y-r*.27f,r*.3f,p);
        }
    }
    private void plate(Canvas c,Bitmap b,float x,float y,float size,float rotation,int alpha){
        if(b==null)return;
        c.save();c.translate(x,y);c.rotate(rotation);
        dst.set(-size*.5f,-size*.5f,size*.5f,size*.5f);
        fill(0xffffffff,alpha);c.drawBitmap(b,null,dst,p);c.restore();
    }

    /** Behind the atlas and health number. Shape, not hue, differentiates the tactical roles. */
    void role(Canvas c,VirusModel.Virus v,float time,boolean motion){
        int type=v.type;
        if(type!=VirusModel.HEALER&&type!=VirusModel.SHIELD&&type!=VirusModel.EXPLOSIVE)return;
        c.save();c.translate(v.x,v.y);
        float r=v.r,t=motion?time:0;
        boolean muted=v.tactics.jam>0;
        if(type==VirusModel.HEALER){
            // Six rounded anthers with a luminous bifurcated feeding filament.
            float pulse=motion?sin(t*3.8f)*.025f:0;
            float open=Math.min(1,Math.max(0,v.tactics.healPulse*4));
            for(int i=0;i<6;i++){
                c.save();c.rotate(i*60+15);
                float end=r*(1.13f+pulse+.10f*open);
                path.rewind();path.moveTo(-r*.30f,-r*.72f);
                path.cubicTo(-r*.44f,-r*1.22f,-r*.14f,-end-r*.17f,0,-end);
                path.cubicTo(r*.25f,-end-r*.17f,r*.37f,-r,r*.18f,-r*.71f);path.close();
                fill(DARK[0],245);c.drawPath(path,p);
                line(0xff6ce0aa,muted?105:239,1.35f);c.drawPath(path,p);
                fill(0xffb8ffe3,muted?96:231);c.drawOval(-r*.064f,-end-r*.03f,r*.064f,-end+r*.12f,p);c.restore();
            }
        }else if(type==VirusModel.SHIELD){
            // Four beveled masonry plates; intentionally *not* a live closed shield-ring cue.
            for(int i=0;i<4;i++){
                c.save();c.rotate(i*90+45);
                path.rewind();path.moveTo(-.47f*r,-.72f*r);path.lineTo(-.51f*r,-1.05f*r);
                path.lineTo(-.34f*r,-1.22f*r);path.lineTo(.34f*r,-1.22f*r);
                path.lineTo(.51f*r,-1.05f*r);path.lineTo(.47f*r,-.72f*r);path.close();
                fill(0xff163449,244);c.drawPath(path,p);
                line(0xff6ad9f7,muted?105:231,1.65f);c.drawPath(path,p);
                line(0xffc4f7ff,muted?100:220,1f);c.drawLine(-r*.32f,-r*1.12f,r*.32f,-r*1.12f,p);c.restore();
            }
        }else{
            // Three swept-away fins, with progressively brighter ignition plugs on a real fuse.
            float hot=Math.max(0,Math.min(1,v.tactics.charge));
            for(int i=0;i<3;i++){
                c.save();c.rotate(120*i-14);
                float reach=(1.28f+(motion?.13f*hot:0))*r;
                path.rewind();path.moveTo(-r*.40f,-r*.73f);path.lineTo(-r*.28f,-reach);
                path.lineTo(-r*.06f,-reach+r*.10f);path.lineTo(r*.13f,-r*.8f);path.close();
                fill(0xff602f3c,246);c.drawPath(path,p);
                line(0xffff9c7e,muted?115:238,1.4f);c.drawPath(path,p);
                fill(0xffffdd8d,muted?100:145+(int)(105*hot));
                c.drawCircle(-r*.22f,-reach+r*.08f,Math.max(1.35f,r*.063f),p);c.restore();
            }
        }
        c.restore();
    }
}
