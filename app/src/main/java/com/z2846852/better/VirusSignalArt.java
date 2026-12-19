package com.z2846852.better;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;

/** Offline, hand-built flight deck graphics. Every active cue fits inside a pre-existing HUD rail. */
final class VirusSignalArt {
    static final int LAUNCH=0, BOSS=1, DANGER=2, COUNTER=3, RECOVER=4, ATTACK=5, DEFENSE=6,
            TACTIC=7, SUCCESS=8, MISSED=9, FORMATION=10;
    static final int CYAN=0xff8bf7ff, GOLD=0xffffd389, CORAL=0xffffa5b0, MINT=0xff83f9df,
            VIOLET=0xffb5b4ff, SKY=0xffa6dcff, PALE=0xffeef8ff, MUTED=0xffb7c9dc;
    private static final int[] ACCENTS={CYAN,GOLD,CORAL,MINT,VIOLET,GOLD,SKY,MINT,MINT,MUTED};
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path slab=new Path(), sigil=new Path();
    private final Typeface strong=Typeface.create("sans-serif-condensed",Typeface.BOLD);
    private final Typeface body=Typeface.create("sans-serif",Typeface.NORMAL);

    private static float unit(float n){return Math.max(0,Math.min(1,n));}
    private static int alpha(int rgb,int a){return (a<<24)|(rgb&0xffffff);}
    private void fill(int col){p.setStyle(Paint.Style.FILL);p.setColor(col);}
    private void line(int col,float width){
        p.setStyle(Paint.Style.STROKE);p.setColor(col);p.setStrokeWidth(width);p.setStrokeCap(Paint.Cap.ROUND);
    }
    private void panelPath(float l,float t,float r,float b,float cut) {
        slab.rewind();slab.moveTo(l+cut,t);slab.lineTo(r-cut,t);slab.lineTo(r,t+cut);
        slab.lineTo(r,b-cut);slab.lineTo(r-cut,b);slab.lineTo(l+cut,b);slab.lineTo(l,b-cut);
        slab.lineTo(l,t+cut);slab.close();
    }
    private void polygon(Canvas c,int col,float a,float b,float d,float e,float f,float g,float h,float i){
        sigil.rewind();sigil.moveTo(a,b);sigil.lineTo(d,e);sigil.lineTo(f,g);sigil.lineTo(h,i);sigil.close();
        fill(col);c.drawPath(sigil,p);
    }

    /** Ordinary event text is high contrast. Optical flare sits on the frame, not on the letters. */
    private void text(Canvas c,String phrase,float x,float y,float size,float width,int col,boolean title){
        if(phrase.isEmpty())return;
        fill(col);p.setTypeface(title?strong:body);p.setTextAlign(Paint.Align.LEFT);p.setTextSize(size);
        p.setTextSize(size*Math.min(1,width/Math.max(1,p.measureText(phrase))));
        c.drawText(phrase,x,y,p);
    }

    /** Primary and secondary hierarchy, with a single optional sweep driven by real progress. */
    void card(Canvas c,int kind,String title,String sub,float left,boolean showProgress,boolean motion){
        card(c,kind,title,sub,left,showProgress,motion,false);
    }

    void card(Canvas c,int kind,String title,String sub,float left,boolean showProgress,boolean motion,boolean split){
        renderCard(c,kind,title,sub,left,showProgress,motion,split,ACCENTS[kind]);
    }

    void formation(Canvas c, String title, String hint, float left, int sectorColor, boolean motion) {
        renderCard(c, FORMATION, title, hint, left, true, motion, false, sectorColor);
    }

    private void renderCard(Canvas c,int kind,String title,String sub,float left,
                            boolean showProgress,boolean motion,boolean split,int ink){
        panelPath(9,-44,351,-3,7);
        fill(0xff0a1224);c.drawPath(slab,p);
        line(alpha(ink,128),1);c.drawPath(slab,p);
        polygon(c,alpha(ink,27),9,-37,16,-44,102,-44,57,-3);
        polygon(c,alpha(ink,17),58,-3,88,-44,109,-44,78,-3);
        polygon(c,alpha(ink,14),249,-3,298,-44,344,-44,351,-37);
        line(ink,1.4f);c.drawLine(16,-43,62,-43,p);c.drawLine(345,-3,320,-3,p);
        line(alpha(ink,150),1);
        c.drawLine(309,-44,344,-44,p);
        for(int i=0;i<4;i++){
            float x=318+i*6;
            polygon(c,alpha(ink,100+i*26),x,-35,x+3,-35,x-1,-29,x-4,-29);
        }
        glyph(c,kind,ink,36,-24);
        text(c,title,64,-25,16,split?173:242,PALE,true);
        text(c,sub,64,-12,kind==FORMATION?11.8f:10.5f,split?150:246,ink,false);
        if(showProgress)meter(c,64,-7,split?244:310,1.5f,left,ink,motion);
        else{line(alpha(ink,90),1);c.drawLine(64,-7,115,-7,p);c.drawLine(121,-7,134,-7,p);}
    }

    boolean hasConcurrentBadge(int kind){
        return kind==BOSS||kind==DANGER||kind==COUNTER;
    }

    /** Urgent channel in the reserved upper rail, alongside rather than over the tactical order. */
    void concurrentBadge(Canvas c,int kind){
        int ink=ACCENTS[kind];
        String main=kind==BOSS?"首领来袭":kind==DANGER?"红圈锁定":"干净闪避";
        String minor=kind==BOSS?"准备迎战":kind==DANGER?"立即横移":"反击弹已发射";
        panelPath(249,-43,350,-4,7);
        fill(0xff172034);c.drawPath(slab,p);
        fill(alpha(ink,43));c.drawPath(slab,p);
        line(ink,1.2f);c.drawPath(slab,p);
        glyph(c,kind,ink,265,-24);
        text(c,main,282,-24,14,61,PALE,true);
        text(c,minor,282,-13,9.5f,61,ink,false);
    }

    /** Large semantic glyph silhouettes, outlined so reduced-motion mode keeps the same distinction. */
    private void glyph(Canvas c,int kind,int ink,float x,float y){
        c.save();c.translate(x,y);
        fill(alpha(ink,24));c.drawCircle(0,0,15,p);
        line(alpha(ink,114),1.15f);
        c.drawArc(-15,-15,15,15,-90,87,false,p);c.drawArc(-15,-15,15,15,91,87,false,p);
        sigil.rewind();
        switch(kind){
            case BOSS:
                sigil.moveTo(-10,-7);sigil.lineTo(-4,-1);sigil.lineTo(0,-11);sigil.lineTo(4,-1);
                sigil.lineTo(10,-7);sigil.lineTo(8,6);sigil.lineTo(-8,6);sigil.close();
                fill(alpha(ink,96));c.drawPath(sigil,p);line(ink,1.65f);c.drawPath(sigil,p);
                c.drawLine(-5,9,5,9,p);break;
            case DANGER:
                sigil.moveTo(0,-11);sigil.lineTo(11,8);sigil.lineTo(-11,8);sigil.close();
                line(ink,1.9f);c.drawPath(sigil,p);c.drawLine(0,-4,0,1,p);
                fill(PALE);c.drawCircle(0,4.5f,1.4f,p);break;
            case LAUNCH:
                sigil.moveTo(0,-11);sigil.lineTo(9,7);sigil.lineTo(0,3);sigil.lineTo(-9,7);sigil.close();
                fill(alpha(ink,104));c.drawPath(sigil,p);line(ink,1.55f);c.drawPath(sigil,p);
                c.drawLine(-5,10,-2,7,p);c.drawLine(5,10,2,7,p);break;
            case FORMATION:
                line(ink, 1.65f);
                for (int i = 0; i < 3; i++) {
                    float axis = -7 + i * 6.5f, span = 6.5f + i * 1.2f;
                    c.drawLine(-span,axis,0,axis-3.5f,p); c.drawLine(0,axis-3.5f,span,axis,p);
                }
                break;
            case COUNTER: case ATTACK:
                sigil.moveTo(-5,-10);sigil.lineTo(7,-10);sigil.lineTo(2,-2);sigil.lineTo(9,-2);
                sigil.lineTo(-3,11);sigil.lineTo(0,2);sigil.lineTo(-7,2);sigil.close();
                fill(ink);c.drawPath(sigil,p);break;
            case DEFENSE:
                sigil.moveTo(0,-10);sigil.lineTo(8,-6);sigil.lineTo(8,1);sigil.lineTo(4,7);
                sigil.lineTo(0,10);sigil.lineTo(-4,7);sigil.lineTo(-8,1);sigil.lineTo(-8,-6);sigil.close();
                fill(alpha(ink,89));c.drawPath(sigil,p);line(ink,1.55f);c.drawPath(sigil,p);
                c.drawLine(-3,0,3,0,p);c.drawLine(0,-3,0,3,p);break;
            case RECOVER:
                line(ink,1.75f);c.drawArc(-9,-9,9,9,-160,277,false,p);
                c.drawLine(-9,-4,-9,-10,p);c.drawLine(-9,-4,-4,-5,p);c.drawLine(0,-5,0,1,p);
                c.drawLine(0,1,4,3,p);break;
            case SUCCESS:
                line(ink,2.4f);c.drawLine(-8,0,-2,6,p);c.drawLine(-2,6,8,-6,p);break;
            case MISSED:
                line(ink,1.8f);c.drawLine(-7,0,7,0,p);break;
            default:
                line(ink,1.55f);c.drawCircle(0,0,7,p);c.drawLine(-11,0,-6,0,p);
                c.drawLine(11,0,6,0,p);c.drawLine(0,-11,0,-6,p);c.drawLine(0,11,0,6,p);
                fill(PALE);c.drawCircle(0,0,2,p);
        }
        c.restore();
    }

    void meter(Canvas c,float left,float base,float right,float thick,float fraction,int ink,boolean motion){
        fill(0xff233850);c.drawRoundRect(left,base-thick,right,base+thick,2,2,p);
        float end=left+(right-left)*unit(fraction);
        if(end<=left)return;
        fill(alpha(ink,229));c.drawRoundRect(left,base-thick,end,base+thick,2,2,p);
        if(motion&&end>left+13&&end<right){
            // One soft tracking edge, no rapid opacity oscillation.
            fill(alpha(PALE,145));c.drawRoundRect(end-9,base-thick,end,base+thick,2,2,p);
        }
    }

    /** Existing 43-unit combat header; decoration never adds a new body overlay. */
    void hud(Canvas c){
        fill(0xff101729);c.drawRect(0,0,360,43,p);
        polygon(c,0xff162644,0,0,79,0,91,32,0,32);
        polygon(c,0xff172741,268,0,360,0,360,32,255,32);
        line(0xff213454,1);c.drawLine(0,32,360,32,p);
        line(0xff446083,1);c.drawLine(0,42,360,42,p);
        line(0xff76dded,1.25f);c.drawLine(1,6,1,25,p);
        line(0xff8796e8,1.25f);c.drawLine(359,6,359,25,p);
    }

    /** Small alternate warning to coexist with a real active/pending tactic instead of replacing it. */
    void secondary(Canvas c,String label,int kind,float x,float baseline){
        int ink=ACCENTS[kind];
        fill(alpha(ink,45));c.drawCircle(x-7,baseline-4,4,p);
        fill(ink);c.drawCircle(x-7,baseline-4,1.7f,p);
        text(c,label,x,baseline,10.5f,149,ink,true);
    }

    void block(Canvas c,String title,String sub,int kind){
        int ink=ACCENTS[kind];
        panelPath(38,228,322,355,15);
        fill(0xf40a152b);c.drawPath(slab,p);
        line(alpha(ink,150),1.6f);c.drawPath(slab,p);
        line(ink,2);c.drawLine(52,229,109,229,p);c.drawLine(307,354,256,354,p);
        glyph(c,kind,ink,180,261);
        fill(PALE);p.setTypeface(strong);p.setTextAlign(Paint.Align.CENTER);p.setTextSize(29);c.drawText(title,180,307,p);
        fill(ink);p.setTypeface(body);p.setTextAlign(Paint.Align.CENTER);p.setTextSize(13);c.drawText(sub,180,332,p);
    }
}
