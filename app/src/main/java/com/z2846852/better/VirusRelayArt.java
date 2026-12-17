package com.z2846852.better;

import android.content.Context;
import android.graphics.*;
import android.view.View;

/** An illuminated, symbol-coded route on the map and in the arena. All coordinates are game units. */
final class VirusRelayArt {
    private static final int MINT=0xff64ffe3;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path=new Path();
    private static final String[] FRACTION={"0/3","1/3","2/3","3/3"};
    private static int tint(int ink,int a){return (ink&0xffffff)|(a<<24);}
    VirusRelayArt(){
        p.setTypeface(Typeface.DEFAULT_BOLD);p.setTextAlign(Paint.Align.CENTER);
        p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);
    }
    private void fill(int ink){p.setColor(ink);p.setStyle(Paint.Style.FILL);}
    private void line(int ink,float weight){fill(ink);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(weight);}
    private void text(Canvas c,float x,float y,float size,String s,int ink){
        p.setTextSize(size);
        line(0xee061426,2.5f);c.drawText(s,x,y,p);
        fill(ink);c.drawText(s,x,y,p);
    }
    private void polygon(Canvas c,float x,float y,float radius,int n,int ink){
        path.rewind();
        for(int i=0;i<n;i++){
            double a=i*2*Math.PI/n;
            float px=x+(float)Math.sin(a)*radius,py=y-(float)Math.cos(a)*radius;
            if(i==0)path.moveTo(px,py);else path.lineTo(px,py);
        }
        path.close();fill(ink);c.drawPath(path,p);
    }
    private void shield(Canvas c,int ink){
        path.rewind();path.moveTo(0,-11);path.lineTo(10,-7);path.lineTo(9,3);
        path.quadTo(7,8,0,12);path.quadTo(-7,8,-9,3);path.lineTo(-10,-7);path.close();
        fill(ink);c.drawPath(path,p);
        line(0xff08736b,2.8f);c.drawLine(0,-5,0,6,p);c.drawLine(-5,0,5,0,p);
    }
    private void icon(Canvas c,int kind,int ink){
        switch(kind){
            case VirusRelay.FORK:
                for(int k=-1;k<=1;k++){
                    c.save();c.rotate(k*26,0,8);
                    line(ink,3);c.drawLine(0,5,0,-8,p);
                    line(ink,2);c.drawLine(-3,-5,0,-10,p);c.drawLine(3,-5,0,-10,p);
                    c.restore();
                }
                break;
            case VirusRelay.LENS:
                polygon(c,0,0,13,4,ink);polygon(c,0,0,8,4,0xffb26a18);
                path.rewind();path.moveTo(0,-11);path.lineTo(0,9);path.lineTo(-7,0);path.close();
                fill(0xfffff6c1);c.drawPath(path,p);break;
            case VirusRelay.DRONE:
                path.rewind();path.moveTo(0,-13);path.lineTo(12,7);path.lineTo(0,3);
                path.lineTo(-12,7);path.close();
                fill(ink);c.drawPath(path,p);
                line(0xffddffff,2);c.drawLine(0,7,0,11,p);break;
            case VirusRelay.CHAIN:
                path.rewind();path.moveTo(4,-13);path.lineTo(-9,2);path.lineTo(-2,2);
                path.lineTo(-5,13);path.lineTo(9,-3);path.lineTo(2,-3);path.close();
                fill(ink);c.drawPath(path,p);break;
            case VirusRelay.STRIKE:
                line(ink,2);c.drawCircle(0,0,9,p);c.save();
                for(int j=0;j<4;j++){c.drawLine(0,-5,0,-13,p);c.rotate(90);}c.restore();
                fill(0xfffbe197);c.drawCircle(0,0,2,p);break;
            case VirusRelay.GRAZE:
                c.save();line(ink,1.8f);
                for(int j=0;j<6;j++){
                    c.drawLine(0,0,0,-12,p);c.drawLine(0,-6,3,-9,p);c.drawLine(0,-6,-3,-9,p);c.rotate(60);
                }
                c.restore();break;
            case VirusRelay.LOCK:
                polygon(c,0,0,13,6,ink);polygon(c,0,0,9,6,0xff794216);polygon(c,0,0,5,4,ink);break;
            default:shield(c,ink);
        }
    }
    private void halo(Canvas c,float radius,int ink,float t){
        fill(tint(ink,28));c.drawCircle(0,0,radius+6,p);
        line(tint(ink,53),9);c.drawCircle(0,0,radius-1,p);
        line(tint(ink,198),1.3f);c.drawCircle(0,0,radius-5,p);
        line(0x8cffffff,1);c.drawCircle(0,0,radius+2,p);
        c.save();c.rotate(t*67);
        for(int i=0;i<3;i++){
            line(ink,3);c.drawArc(-radius,-radius,radius,radius,-50,84,false,p);
            line(0xe5ffffff,1.4f);c.drawArc(-radius,-radius,radius,radius,-50,38,false,p);
            fill(ink);c.drawCircle(radius*.70f,radius*.71f,2.2f,p);
            c.rotate(120);
        }c.restore();
    }
    private void ring(Canvas c,float x,float y,float r,int kind,float t,String caption){
        int ink=kind==7?MINT:VirusRelay.COLORS[kind];
        c.save();c.translate(x,y);halo(c,r,ink,t);
        fill(0xd70c142d);c.drawCircle(0,0,16,p);
        icon(c,kind,ink);
        if(caption!=null)text(c,0,r+17,13,caption,ink);
        c.restore();
    }
    void under(Canvas c,VirusModel m,boolean motion){
        VirusRelay a=m.relay;
        float t=motion?m.time:0;
        if(a.wing>0){
            line(0x4a73ffe0,1.6f);c.drawLine(m.shipX,m.shipY,a.wingX,a.wingY,p);
            c.save();c.translate(a.wingX,a.wingY);
            line(0x4460ffea,7);c.drawLine(0,5,0,22,p);
            line(0xff9dfff5,2);c.drawLine(0,4,0,16,p);
            icon(c,VirusRelay.DRONE,MINT);polygon(c,0,0,5,4,0xffffffff);c.restore();
        }
        if(a.meteor>0||a.shock>0){
            int ink=VirusRelay.COLORS[VirusRelay.STRIKE];
            fill(tint(ink,34));c.drawCircle(a.tx,a.ty,108,p);
            line(tint(ink,155),2);c.drawCircle(a.tx,a.ty,108,p);
            float radius=15+82*Math.max(0,a.meteor)/.32f;
            line(0xffffefbd,1.5f);c.drawCircle(a.tx,a.ty,radius,p);
            if(a.meteor>0){
                float y=a.ty-(a.ty+50)*a.meteor/.32f;
                line(0x88ff6425,15);c.drawLine(a.tx,y,a.tx,y-90,p);
                line(0xfffff399,5);c.drawLine(a.tx,y,a.tx,y-56,p);
                polygon(c,a.tx,y,11,4,0xfffefcf4);
            }
        }
        if(!a.open)return;
        switch(a.kind){
            case VirusRelay.FORK:
                ring(c,a.x,a.y,31,VirusRelay.FORK,t,"散射");ring(c,a.x2,a.y2,31,7,-t,"护盾");
                break;
            case VirusRelay.CHAIN:
                for(int k=0;k<14;k++){
                    float f=(k+t*5)%14/14;
                    line(0xbcdcacff,1.6f);c.drawPoint(a.x+(a.x2-a.x)*f,a.y+(a.y2-a.y)*f,p);
                }
                ring(c,a.x,a.y,25,VirusRelay.CHAIN,t,a.locked?"完成":"① 起点");
                ring(c,a.x2,a.y2,25,VirusRelay.CHAIN,-t,"② 雷击");
                if(a.locked){line(0xfff5caff,3);c.drawCircle(a.x2,a.y2,33,p);}
                break;
            case VirusRelay.LENS:
                ring(c,a.x,a.y,VirusRelay.LENS_RADIUS,a.kind,t,FRACTION[a.shots]);
                line(0x9cffe293,1);
                for(int i=0;i<18;i++)c.drawLine(a.x,a.y+32+i*12,a.x,a.y+36+i*12,p);
                break;
            case VirusRelay.DRONE:
                ring(c,a.x,a.y,39,a.kind,t,a.locked?"连接中":"跟随");
                line(0xffffffff,4);c.drawArc(a.x-44,a.y-44,a.x+44,a.y+44,-90,360*a.hold/VirusRelay.DRONE_TIME,false,p);
                if(a.locked){line(MINT,2);c.drawLine(a.x,a.y,m.shipX,m.shipY,p);}
                break;
            case VirusRelay.GRAZE:
                if(a.locked){line(0xcc9defff,2);c.drawLine(a.x,a.y,m.shipX,m.shipY,p);}
                line(a.locked?0xffedffff:0x966fe6ff,a.locked?3:1.5f);c.drawCircle(m.shipX,m.shipY,32,p);
                break;
            case VirusRelay.STRIKE:
                VirusModel.Virus best=null;
                for(VirusModel.Virus v:m.viruses)if(v.y>94&&v.y<420&&(best==null||v.hp>best.hp))best=v;
                if(best!=null){
                    c.save();c.translate(best.x,best.y);
                    float d=best.r+10+(float)Math.sin(t*4)*3;
                    line(0xfffcb877,2);
                    for(int i=0;i<4;i++){c.drawLine(0,-d,6,-d,p);c.drawLine(0,-d,0,-d-6,p);c.rotate(90);}
                    c.restore();
                }
                break;
            default:break;
        }
    }
    void over(Canvas c,VirusModel m,boolean motion){
        VirusRelay a=m.relay;
        if(a.open&&a.kind==VirusRelay.LOCK&&a.hasCore()){
            c.save();c.translate(a.x,a.y);
            halo(c,15,0xffffcb76,motion?m.time:0);
            polygon(c,0,0,7,4,0xffffeb86);c.restore();
        }
        if(a.flash>0&&a.lastReward>=0&&m.bossAlert<=0){
            float y=m.shipY<260?477:92;
            for(VirusModel.Virus v:m.viruses){
                if(Math.abs(v.x-180)<v.r+85&&Math.abs(v.y-y)<v.r+16)return;
            }
            int ink=a.lastReward==7?MINT:VirusRelay.COLORS[a.lastReward];
            float z=motion?Math.min(1,(1.31f-a.flash)*7):1;
            c.save();c.translate(180,y);c.scale(z,z);
            fill(0xf0061328);c.drawRoundRect(-81,-15,81,15,15,15,p);
            line(tint(ink,169),1);c.drawRoundRect(-81,-15,81,15,15,15,p);
            c.save();c.translate(-61,0);c.scale(.74f,.74f);icon(c,a.lastReward,ink);c.restore();
            text(c,10,4,12,VirusRelay.REWARDS[a.lastReward]+"   +"+a.bonus+" 金",ink);
            c.restore();
        }
    }
    static final class Track extends View {
        final VirusRelayArt art=new VirusRelayArt();
        final int level;
        Track(Context context,int level){
            super(context);this.level=level;
            setContentDescription("三波支援："+VirusRelay.route(level));
        }
        @Override protected void onDraw(Canvas c){
            float u=Math.min(getWidth()/270f,getHeight()/40f);
            float w=getWidth()/u;
            c.save();c.scale(u,u);c.translate(0,getHeight()/u/2);
            art.fill(0xb0061126);c.drawRoundRect(0,-18,w,18,12,12,art.p);
            for(int i=0;i<3;i++){
                int kind=VirusRelay.task(level,i+1),ink=VirusRelay.COLORS[kind];
                c.save();c.translate((i+.5f)*w/3-18,0);
                art.fill(tint(ink,33));c.drawCircle(0,0,13,art.p);
                c.save();c.scale(.75f,.75f);art.icon(c,kind,ink);c.restore();
                art.text(c,30,4.5f,13,VirusRelay.NAMES[kind],ink);
                if(i<2)art.text(c,w/6+18,5,16,"›",0xff91b3cf);
                c.restore();
            }
            c.restore();
        }
    }
}
