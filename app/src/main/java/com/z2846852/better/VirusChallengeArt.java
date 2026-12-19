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
    private final VirusSignalArt signal;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path mark=new Path();
    private final DashPathEffect dash=new DashPathEffect(new float[]{4,4},0);
    private final Typeface label=Typeface.create("sans-serif-condensed",Typeface.BOLD);
    private final Typeface body=Typeface.create("sans-serif",Typeface.NORMAL);

    VirusChallengeArt(VirusSignalArt signal){this.signal=signal;}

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

    boolean hasCard(VirusStageChallenge s){
        return s.pendingBossReward||shown(s)||s.phase==VirusStageChallenge.PHASE_REWARD
                ||s.phase==VirusStageChallenge.PHASE_MISSED;
    }

    /** This entire card lives outside the combat clip, including the richer title and sigil. */
    void drawCard(Canvas c,VirusStageChallenge s,boolean motion,int cue) {
        drawOrder(c,s,motion,signal.hasConcurrentBadge(cue));
        if(signal.hasConcurrentBadge(cue))signal.concurrentBadge(c,cue);
    }

    private void drawOrder(Canvas c,VirusStageChallenge s,boolean motion,boolean split) {
        if(s.pendingBossReward){
            boolean attack=s.choice==VirusStageChallenge.CHOICE_ATTACK;
            signal.card(c,attack?VirusSignalArt.ATTACK:VirusSignalArt.DEFENSE,
                    "战术已锁定 · 首领入场生效",attack?"进攻 · 射速×2":"防守 · 无敌",0,false,motion,split);
            return;
        }
        if(!shown(s)){
            if(s.phase==VirusStageChallenge.PHASE_REWARD||s.phase==VirusStageChallenge.PHASE_MISSED)result(c,s,motion,split);
            return;
        }
        boolean active=s.phase==VirusStageChallenge.PHASE_ACTIVE;
        int kind=VirusSignalArt.TACTIC;
        if(s.kind==VirusStageChallenge.SWITCH&&s.attemptChoice!=0)
            kind=s.attemptChoice==VirusStageChallenge.CHOICE_ATTACK?VirusSignalArt.ATTACK:VirusSignalArt.DEFENSE;
        signal.card(c,kind,s.title(),s.hint(),
                s.duration>0?unit(s.remaining/s.duration):0,true,motion,split);
        if(!split)signal.secondary(c,active?"挑战":"预告",kind,252,-27);
        if(active&&s.kind==VirusStageChallenge.HOLD){
            int n=Math.min(3,Math.round(3*unit(s.progress)));
            for(int i=0;i<3;i++)pulseMark(c,(split?219:317)+i*10,-17,i<n);
        }else if(active&&s.kind==VirusStageChallenge.SWITCH&&s.attemptChoice!=0){
            signal.meter(c,split?215:313,-16,split?244:343,1.4f,s.progress,
                    s.attemptChoice==VirusStageChallenge.CHOICE_ATTACK?AMBER:BLUE,motion);
        }
    }

    private void pulseMark(Canvas c,float x,float y,boolean done) {
        mark.rewind();
        mark.moveTo(x-4,y); mark.lineTo(x,y-3); mark.lineTo(x+4,y); mark.lineTo(x,y+3); mark.close();
        if(done) ink(MINT);
        else rail(NEUTRAL,1f,false);
        c.drawPath(mark,p);
    }

    private void result(Canvas c,VirusStageChallenge s,boolean motion,boolean split) {
        boolean won=s.phase==VirusStageChallenge.PHASE_REWARD;
        String label;
        if(!won) label="支援未触发 · 继续战斗";
        else if(s.kind==VirusStageChallenge.SWITCH && s.choice==VirusStageChallenge.CHOICE_ATTACK) label="前压成功 · 射速×2（3.5秒）";
        else if(s.kind==VirusStageChallenge.SWITCH && s.choice==VirusStageChallenge.CHOICE_DEFENSE) label="后撤成功 · 无敌 2.2 秒";
        else if(s.kind==VirusStageChallenge.CATCH) label="避开扫描 · 无敌 1.5 秒";
        else label="无伤压制 · 火力×2（3秒）";
        signal.card(c,won?VirusSignalArt.SUCCESS:VirusSignalArt.MISSED,
                won?"战术支援 · 已达成":"战术支援 · 未达成",label,0,false,motion,split);
    }
}
