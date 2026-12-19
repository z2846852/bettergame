package com.z2846852.better;

import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;

/** Shape-first instructions for the optional native maneuvers. No opacity flash, screen shake or scaled sprites. */
final class VirusChallengeArt {
    private static final int PAPER=0xffeffaf9, INK=0xf0162033, NEUTRAL=0xffbdc6d3;
    private static final int MINT=0xff68e8bc, AMBER=0xffffc77f, BLUE=0xff97ddff;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path mark=new Path();
    private final DashPathEffect dash=new DashPathEffect(new float[]{4,4},0);
    private final Typeface label=Typeface.create("sans-serif-condensed",Typeface.BOLD);
    private final Typeface body=Typeface.create("sans-serif",Typeface.NORMAL);

    private static boolean shown(VirusStageChallenge s) {
        return s.phase==VirusStageChallenge.PHASE_TELEGRAPH || s.phase==VirusStageChallenge.PHASE_ACTIVE;
    }
    private static float unit(float n){return Math.max(0,Math.min(1,n));}
    private static int alpha(int col,int a){return (col & 0x00ffffff)|(a<<24);}

    private void ink(int col) {
        p.setStyle(Paint.Style.FILL); p.setColor(col); p.setPathEffect(null);
    }
    private void rail(int col,float width,boolean dotted) {
        p.setStyle(Paint.Style.STROKE); p.setColor(col); p.setStrokeWidth(width);
        p.setStrokeCap(dotted?Paint.Cap.BUTT:Paint.Cap.ROUND); p.setPathEffect(dotted?dash:null);
    }
    private void text(Canvas c,String phrase,float x,float base,float size,int col,boolean bold) {
        ink(col); p.setTypeface(bold?label:body); p.setTextSize(size);
        p.setTextAlign(Paint.Align.CENTER); c.drawText(phrase,x,base,p);
    }
    private void badge(Canvas c,String phrase,float x,float y,int col) {
        ink(INK); c.drawRoundRect(x-33,y-8,x+33,y+8,6,6,p);
        text(c,phrase,x,y+3.4f,10,col,true);
    }

    void drawUnder(Canvas c,VirusStageChallenge s,boolean motion) {
        if (!shown(s)) return;
        boolean active=s.phase==VirusStageChallenge.PHASE_ACTIVE;
        c.save(); c.clipRect(0,44,360,600);
        if (s.kind==VirusStageChallenge.CATCH) {
            int opacity=active?47:26;
            ink(alpha(MINT,opacity)); c.drawRect(s.x1,s.y1,s.x2,s.y2,p);
            rail(alpha(MINT,active?224:168),2f,!active);
            c.drawLine(s.x1,s.y1,s.x1,s.y2,p); c.drawLine(s.x2,s.y1,s.x2,s.y2,p);
            // Inward brackets mark the whole band, not a circular pickup or a red damage field.
            rail(alpha(MINT,174),2f,false);
            for(int i=0;i<3;i++) {
                float y=196+i*140;
                tick(c,s.x1,y,1); tick(c,s.x2,y,-1);
            }
            // A restrained single sweep only if motion is enabled. Doesn't represent a new hit box.
            if(active&&motion&&s.duration>0) {
                float y=s.y1+(s.y2-s.y1)*(1-unit(s.remaining/s.duration));
                rail(alpha(MINT,126),1.5f,false);
                c.drawLine(s.x1,y,s.x2,y,p);
            }
        } else if(s.kind==VirusStageChallenge.SWITCH&&s.choiceArmed) {
            ink(alpha(AMBER,active&&s.attemptChoice==VirusStageChallenge.CHOICE_ATTACK?43:22));
            c.drawRect(0,44,360,s.y1,p);
            ink(alpha(BLUE,active&&s.attemptChoice==VirusStageChallenge.CHOICE_DEFENSE?43:22));
            c.drawRect(0,s.y2,360,600,p);
            rail(alpha(AMBER,179),1.7f,s.attemptChoice!=VirusStageChallenge.CHOICE_ATTACK); c.drawLine(0,s.y1,360,s.y1,p);
            rail(alpha(BLUE,179),1.7f,s.attemptChoice!=VirusStageChallenge.CHOICE_DEFENSE); c.drawLine(0,s.y2,360,s.y2,p);
            rail(alpha(AMBER,210),2f,false); verticalArrow(c,22,s.y1-9,-1);
            rail(alpha(BLUE,210),2f,false); verticalArrow(c,22,s.y2+9,1);
            badge(c,"上攻 · 射速",57,s.y1-12,AMBER);
            badge(c,"下撤 · 护身",57,s.y2+12,BLUE);
        }
        p.setPathEffect(null);
        c.restore();
    }

    private void tick(Canvas c,float x,float y,int sign) {
        c.drawLine(x+3*sign,y-4,x+8*sign,y,p);
        c.drawLine(x+8*sign,y,x+3*sign,y+4,p);
    }
    private void verticalArrow(Canvas c,float x,float y,int sign) {
        c.drawLine(x,y-6*sign,x,y,p);
        c.drawLine(x-4,y-4*sign,x,y,p);
        c.drawLine(x+4,y-4*sign,x,y,p);
    }

    /** This card is outside the battle clip in the reserved top rail. */
    void drawCard(Canvas c,VirusStageChallenge s) {
        if(s.pendingBossReward){
            // Keep the chosen tactic visible until the actual boss arrives,
            // independently of the manual and relay timers.
            ink(INK);c.drawRoundRect(55,-42,305,-5,9,9,p);
            text(c,"战术已锁定 · 首领入场生效",180,-27,12,AMBER,true);
            boolean attack=s.choice==VirusStageChallenge.CHOICE_ATTACK;
            text(c,attack?"进攻 · 射速×2":"防守 · 无敌",180,-13,10.5f,attack?AMBER:BLUE,false);
            return;
        }
        if (!shown(s)) {
            if (s.phase==VirusStageChallenge.PHASE_REWARD || s.phase==VirusStageChallenge.PHASE_MISSED) result(c,s);
            return;
        }
        boolean active=s.phase==VirusStageChallenge.PHASE_ACTIVE;
        int col=s.kind==VirusStageChallenge.SWITCH?AMBER:MINT;
        ink(INK); c.drawRoundRect(55,-43,305,-4,9,9,p);
        text(c,s.title(),116,-29,12,col,true);
        text(c,active?"可选挑战":"预告",268,-29,9,NEUTRAL,false);
        text(c,s.hint(),180,-17,10.5f,PAPER,false);
        float remain=s.duration>0?unit(s.remaining/s.duration):0;
        float y=-10;
        ink(0xff34435a); c.drawRoundRect(86,y,274,y+3,1.5f,1.5f,p);
        if(remain>0) {
            ink(alpha(col,active?244:153)); c.drawRoundRect(86,y,86+188*remain,y+3,1.5f,1.5f,p);
        }
        if(active && s.kind==VirusStageChallenge.HOLD) {
            int n=Math.min(3,Math.round(3*unit(s.progress)));
            for(int i=0;i<3;i++) pulseMark(c,171+i*12,-33,i<n);
        } else if(active && s.kind==VirusStageChallenge.SWITCH&&s.attemptChoice!=0) {
            float chosen=unit(s.progress);
            ink(0xff34435a); c.drawRoundRect(169,-35,225,-31,2,2,p);
            if(chosen>0) {
                ink(s.attemptChoice==VirusStageChallenge.CHOICE_ATTACK?AMBER:BLUE);
                c.drawRoundRect(169,-35,169+56*chosen,-31,2,2,p);
            }
        }
    }

    private void pulseMark(Canvas c,float x,float y,boolean done) {
        mark.rewind();
        mark.moveTo(x-4,y); mark.lineTo(x,y-3); mark.lineTo(x+4,y); mark.lineTo(x,y+3); mark.close();
        if(done) ink(MINT);
        else rail(NEUTRAL,1f,false);
        c.drawPath(mark,p);
    }

    private void result(Canvas c,VirusStageChallenge s) {
        boolean won=s.phase==VirusStageChallenge.PHASE_REWARD;
        String label;
        if(!won) label="支援未触发 · 继续战斗";
        else if(s.kind==VirusStageChallenge.SWITCH && s.choice==VirusStageChallenge.CHOICE_ATTACK) label="前压成功 · 射速×2（3.5秒）";
        else if(s.kind==VirusStageChallenge.SWITCH && s.choice==VirusStageChallenge.CHOICE_DEFENSE) label="后撤成功 · 无敌 2.2 秒";
        else if(s.kind==VirusStageChallenge.CATCH) label="避开扫描 · 无敌 1.5 秒";
        else label="无伤压制 · 火力×2（3秒）";
        ink(INK); c.drawRoundRect(55,-42,305,-5,9,9,p);
        text(c,label,180,-19,12,won?MINT:NEUTRAL,true);
    }
}
