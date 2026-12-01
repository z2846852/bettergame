package com.z2846852.better;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.LinearGradient;
import android.graphics.Shader;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.HapticFeedbackConstants;

/** Original procedural graphics, with a logical 360x600 playfield. */
final class VirusView extends View {
    interface Listener {void finished(boolean win,int coins,int score);}
    final VirusModel model=new VirusModel();
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path=new Path();
    private final Listener listener;
    private long last;
    private float accumulator,scale=1,ox,oy,lastX,lastY;
    private int pointer=-1,seenKill,seenBoss,seenHit,seenFire,seenSplit,seenShield,seenSkill,seenWarning,seenBoost,seenCrit,seenWave,shipSkin; private final int[] seenWeapons=new int[10]; private final VirusAudio audio; private final VirusArt art;
    private boolean suspended=true,notified=false,haptics=true;
    VirusView(Context c,Listener listener,VirusAudio audio){super(c);this.listener=listener;setFocusable(true);this.audio=audio;art=new VirusArt(c);}
    void setShipSkin(int skin){shipSkin=skin;}
    void start(int level,int power,int rate,int side,int sideLevel){
        model.start(level,power,rate,side,sideLevel);notified=false;seenKill=seenBoss=seenHit=seenFire=seenSplit=seenShield=seenSkill=seenWarning=seenBoost=seenCrit=seenWave=0;java.util.Arrays.fill(seenWeapons,0);
        accumulator=0;last=0;pointer=-1;suspended=false;invalidate();
    }
    void suspend(boolean value){suspended=value;pointer=-1;last=0;accumulator=0;invalidate();}
    void setHaptics(boolean value){haptics=value;}
    void release(){}
    @Override protected void onSizeChanged(int w,int h,int oldW,int oldH){
        scale=Math.max(.01f,Math.min(w/VirusModel.W,h/VirusModel.H));ox=(w-VirusModel.W*scale)*.5f;oy=(h-VirusModel.H*scale)*.5f;
    }
    private void color(int c){paint.setColor(c);paint.setStyle(Paint.Style.FILL);paint.setShader(null);}
    private void text(Canvas c,String s,float x,float y,float size,int col,boolean center){
        color(col);paint.setTextSize(size);paint.setTypeface(android.graphics.Typeface.create("sans-serif-condensed",android.graphics.Typeface.BOLD));
        paint.setTextAlign(center?Paint.Align.CENTER:Paint.Align.LEFT);c.drawText(s,x,y,paint);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        long now=SystemClock.uptimeMillis();
        if(!suspended&&model.state==VirusModel.RUNNING){
            if(last!=0)accumulator+=Math.min(.10f,(now-last)/1000f);
            while(accumulator>=1f/120f&&model.state==VirusModel.RUNNING){model.step(1f/120f);accumulator-=1f/120f;}
            if(seenFire!=model.fireSerial){seenFire=model.fireSerial;audio.play(VirusAudio.SHOT);}
            if(seenHit!=model.hitSerial){seenHit=model.hitSerial;audio.play(VirusAudio.HIT);}
            if(seenKill!=model.killSerial){seenKill=model.killSerial;audio.play(VirusAudio.POP);if(haptics)performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);}
            if(seenSplit!=model.splitSerial){seenSplit=model.splitSerial;audio.play(VirusAudio.SPLIT);}
            if(seenCrit!=model.critSerial){seenCrit=model.critSerial;audio.play(VirusAudio.CRIT);}
            if(seenShield!=model.shieldSerial){seenShield=model.shieldSerial;audio.play(VirusAudio.SHIELD);}
            if(seenSkill!=model.skillSerial){seenSkill=model.skillSerial;audio.play(VirusAudio.SKILL);}
            if(seenWarning!=model.warningSerial){seenWarning=model.warningSerial;audio.play(VirusAudio.WARNING);}
            if(seenBoost!=model.boostSerial){seenBoost=model.boostSerial;audio.play(VirusAudio.BOOST);}
            if(seenWave!=model.endlessCleared){seenWave=model.endlessCleared;audio.play(VirusAudio.WAVE);}
            for(int i=1;i<seenWeapons.length;i++)if(seenWeapons[i]!=model.weaponSerial[i]){seenWeapons[i]=model.weaponSerial[i];audio.weapon(i);}
            if(seenBoss!=model.bossSerial){seenBoss=model.bossSerial;audio.play(VirusAudio.BOSS);if(haptics)performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);}
        }
        last=now;
        c.drawColor(0xFF080D1D);c.save();c.translate(ox,oy);c.scale(scale,scale);c.clipRect(0,0,360,600);
        art.draw(c,art.background,180,300,360,600);
        for(int i=0;i<48;i++){
            float x=(i*97%351)+4,y=(i*149%600+model.time*(8+i%3*8))%600;
            color(i%6==0?0xFF6883AA:0xFF2E4262);c.drawCircle(x,y,i%6==0?1.4f:.65f,paint);
        }
        for(VirusModel.Shot s:model.shots){
            int col=s.kind==VirusModel.MISSILE?0xFFFFBB65:s.kind==VirusModel.SPREAD?0xFFC8A1FF:0xFF79FAE1;
            color(0x333BFFDB);c.drawCircle(s.x,s.y,s.r*2.4f,paint);color(col);
            if(s.kind==VirusModel.MISSILE){art.rotated(c,art.weapon(s.kind),s.x,s.y,13,19,(float)Math.toDegrees(Math.atan2(s.vx,-s.vy)));}else{c.drawRoundRect(s.x-s.r,s.y-6,s.x+s.r,s.y+6,s.r,s.r,paint);color(0xCCFFFFFF);c.drawRoundRect(s.x-1,s.y-5,s.x+1,s.y+2,1,1,paint);}
        }
        if(model.laserFlash>0){color(0x5541D9FF);c.drawRect(model.laserX-10,44,model.laserX+10,model.shipY,paint);color(0xFFB3F7FF);c.drawRect(model.laserX-2,44,model.laserX+2,model.shipY,paint);}
        c.save();if(model.shake>0)c.translate((float)Math.sin(model.time*100)*Math.min(4,model.shake*12),0);
        for(VirusModel.Hazard h:model.hazards){color((h.color&0xffffff)|(h.delay>0?0x35000000:0x99000000));c.drawCircle(h.x,h.y,h.r,paint);color(h.color);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1.8f);c.drawCircle(h.x,h.y,h.r,paint);}
        for(VirusModel.Virus v:model.viruses){drawVirus(c,v);if(v.type==VirusModel.BOSS&&v.warning>0){color(0xBFFF6969);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2);c.drawCircle(v.x,v.y,v.r+9+(1-v.warning)*10,paint);if(v.bossKind==0)c.drawLine(v.x,v.y,v.aimX,v.aimY,paint);text(c,"预警 · "+VirusBoss.NAMES[v.bossKind],v.x,v.y-v.r-18,11,0xFFFF9990,true);}}
        for(VirusModel.FloatText n:model.numbers){text(c,n.text,n.x,n.y,11,n.color,true);}
        c.restore();
        for(VirusModel.Burst b:model.bursts){color(b.color);paint.setAlpha((int)(255*b.life/b.full));c.drawCircle(b.x,b.y,b.r,paint);paint.setAlpha(255);}
        if(model.state!=VirusModel.LOST)drawShip(c);
        color(0xEA10192E);c.drawRect(0,0,360,42,paint);
        text(c,"关卡 "+model.level,12,18,13,Color.WHITE,false);
        text(c,"金币 "+model.coins+"  护盾 "+model.shields,12,34,10,0xFFFFCC72,false);
        text(c,"积分 "+model.score,245,19,13,Color.WHITE,false);
        color(0xFF33415D);c.drawRoundRect(118,25,237,32,4,4,paint);
        color(0xFF52E1CD);float progress=model.total==0?0:(float)model.spawned/model.total;c.drawRoundRect(118,25,118+119*progress,32,4,4,paint);
        if(model.boost>0||model.rateBoost>0)text(c,(model.boost>0?"火力×2 ":"")+(model.rateBoost>0?"射速×2":""),180,85,15,0xFF7BFFE0,true);
        if(model.link!=0)text(c,VirusGear.EVOLUTIONS[model.link],180,101,11,0xFFB8A6FF,true);
        if(model.combo>=3)text(c,model.combo+" 连击",180,66,19,0xFFFFDC7B,true);
        if(suspended&&model.state==VirusModel.RUNNING){color(0xAA080D1D);c.drawRect(0,0,360,600,paint);text(c,"已暂停",180,300,26,Color.WHITE,true);}
        if(model.state==VirusModel.READY){text(c,"病毒大作战",180,275,28,Color.WHITE,true);text(c,"拖动飞船 · 自动射击",180,310,15,0xFFB8D5E9,true);}
        if(model.state==VirusModel.WON||model.state==VirusModel.LOST){
            color(0xBB080D1D);c.drawRect(0,0,360,600,paint);
            text(c,model.state==VirusModel.WON?"关卡完成！":"飞船被击中",180,270,28,Color.WHITE,true);
            text(c,"击破 "+model.kills+" · 积分 "+model.score,180,303,16,0xFFBCD4E9,true);
            if(!notified){notified=true;boolean win=model.state==VirusModel.WON;int reward=model.settleReward(win),score=model.score;post(()->listener.finished(win,reward,score));}
        }
        c.restore();
        if(!suspended&&model.state==VirusModel.RUNNING)postInvalidateOnAnimation();
    }
    private void drawVirus(Canvas c,VirusModel.Virus v){
        float r=v.r;int col=v.color;
        color((col&0x00FFFFFF)|0x22000000);c.drawCircle(v.x,v.y,r*1.24f,paint);
        art.rotated(c,art.enemy(v),v.x,v.y,r*2.15f,r*2.15f,(float)Math.sin(model.time*1.5f+v.x*.03f)*12);
        if(v.flash>0){color(0x55FFFFFF);c.drawCircle(v.x,v.y,r*.78f,paint);}
        color(0xE5162236);c.drawCircle(v.x,v.y,r*.48f,paint);
        color(col);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2.5f);
        c.drawArc(v.x-r*.54f,v.y-r*.54f,v.x+r*.54f,v.y+r*.54f,-90,360f*v.hp/v.maxHp,false,paint);
        if(v.shield>0){color(0xFF94DFFF);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(3);c.drawCircle(v.x,v.y,r+3,paint);}
        if(v.type==VirusModel.BOSS)text(c,VirusBoss.NAMES[v.bossKind],v.x,v.y-r-6,12,0xFFFFD56A,true);
        if(v.type==VirusModel.HEALER)text(c,"+",v.x,v.y-r*.36f,10,0xFF49D9AA,true);
        text(c,Integer.toString(v.hp),v.x,v.y+r*.16f,Math.min(r*.75f,v.hp>=10000?r*.49f:r*.68f),Color.WHITE,true);
    }
    private void drawShip(Canvas c){
        float x=model.shipX,y=model.shipY;
        color(0x4452E1CD);c.drawCircle(x,y,19,paint);if(model.invulnerable>0){color(0xFF7BFFE0);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2);c.drawCircle(x,y,22,paint);}
        color(0x55FFAE57);c.drawOval(x-6,y+12,x+6,y+23+(float)Math.sin(model.time*25)*4,paint);
        art.draw(c,art.ship(shipSkin),x,y,43,43);
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        if(suspended||model.state!=VirusModel.RUNNING)return true;
        int action=e.getActionMasked(),index=e.getActionIndex();
        if(action==MotionEvent.ACTION_DOWN){pointer=e.getPointerId(0);lastX=e.getX();lastY=e.getY();return true;}
        if(action==MotionEvent.ACTION_MOVE){
            int i=e.findPointerIndex(pointer);if(i>=0){float x=e.getX(i),y=e.getY(i);model.aim(model.targetX+(x-lastX)/scale,model.targetY+(y-lastY)/scale);lastX=x;lastY=y;}return true;
        }
        if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL||(action==MotionEvent.ACTION_POINTER_UP&&e.getPointerId(index)==pointer)){pointer=-1;performClick();}
        return true;
    }
    @Override public boolean performClick(){super.performClick();return true;}
}
