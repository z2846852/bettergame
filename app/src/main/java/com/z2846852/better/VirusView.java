package com.z2846852.better;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.LinearGradient;
import android.graphics.Shader;
import android.graphics.RadialGradient;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.HapticFeedbackConstants;

/** Kit artwork and native overlays; the model still owns the original 360x600 playfield. */
final class VirusView extends View {
    interface Listener {void finished(boolean win,int coins,int score);}
    final VirusModel model=new VirusModel();
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path=new Path(); private final android.graphics.Typeface hudFont=android.graphics.Typeface.create("sans-serif-condensed",android.graphics.Typeface.BOLD);
    private final Listener listener;
    private final boolean motion=android.os.Build.VERSION.SDK_INT<26||android.animation.ValueAnimator.areAnimatorsEnabled();
    private final Shader sky=new LinearGradient(0,42,0,600,0xFF161C37,0xFF090E1E,Shader.TileMode.CLAMP);
    private final Shader nebula=new RadialGradient(244,225,243,new int[]{0x475F4F99,0x084A6390,0x004A6390},new float[]{0,.7f,1},Shader.TileMode.CLAMP);
    private final Shader progressInk=new LinearGradient(108,0,252,0,0xFF9B9EF9,Ui.ACCENT,Shader.TileMode.CLAMP);
    private float shipTilt;
    private long last;
    private float accumulator,scale=1,ox,oy,lastX,lastY;
    private int pointer=-1,seenKill,seenBoss,seenHit,seenFire,seenSplit,seenShield,seenSkill,seenWarning,seenBoost,seenCrit,seenWave,shipSkin; private final int[] seenWeapons=new int[10]; private final VirusAudio audio; private final VirusArt art;
    private boolean suspended=true,notified=false,haptics=true;
    private int shownCharges=-1;private java.util.function.IntConsumer skillListener;
    void setSkillListener(java.util.function.IntConsumer listener){skillListener=listener;}
    private void right(Canvas c,String s,float x,float y,float size,int col){color(col);paint.setTextSize(size);paint.setTypeface(hudFont);paint.setTextAlign(Paint.Align.RIGHT);c.drawText(s,x,y,paint);}
    private String compact(int value){return value>=1000000?String.format(java.util.Locale.US,"%.1fm",value/1000000f):value>=10000?String.format(java.util.Locale.US,"%.1fk",value/1000f):Integer.toString(value);}
    VirusView(Context c,Listener listener,VirusAudio audio){this(c,listener,audio,true);}
    VirusView(Context c,Listener listener,VirusAudio audio,boolean pack){super(c);this.listener=listener;setFocusable(true);this.audio=audio;art=new VirusArt(c,pack);}
    void setShipSkin(int skin){shipSkin=skin;}
    void start(int level,int power,int rate,int side,int sideLevel){
        model.start(level,power,rate,side,sideLevel);notified=false;seenKill=seenBoss=seenHit=seenFire=seenSplit=seenShield=seenSkill=seenWarning=seenBoost=seenCrit=seenWave=0;java.util.Arrays.fill(seenWeapons,0);
        accumulator=0;last=0;pointer=-1;shipTilt=0;suspended=false;invalidate();
    }
    void suspend(boolean value){suspended=value;pointer=-1;last=0;accumulator=0;invalidate();}
    void setHaptics(boolean value){haptics=value;}
    void release(){}
    @Override protected void onSizeChanged(int w,int h,int oldW,int oldH){
        scale=Math.max(.01f,Math.min(w/VirusModel.W,h/VirusModel.H));ox=(w-VirusModel.W*scale)*.5f;oy=(h-VirusModel.H*scale)*.5f;
    }
    private void color(int c){paint.setColor(c);paint.setStyle(Paint.Style.FILL);paint.setShader(null);}
    private void text(Canvas c,String s,float x,float y,float size,int col,boolean center){
        color(col);paint.setTextSize(size);paint.setTypeface(hudFont);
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
        if(shownCharges!=model.skillCharges){shownCharges=model.skillCharges;final int charges=shownCharges;post(()->{if(isAttachedToWindow()&&skillListener!=null)skillListener.accept(charges);});}
        c.drawColor(Ui.BG);c.save();c.translate(ox,oy);c.scale(scale,scale);c.clipRect(0,0,360,600);
        drawStage(c);
        for(VirusModel.Fx f:model.fx)if(f.kind==VirusModel.FX_GRAVITY||f.kind==VirusModel.FX_FROST||f.kind==VirusModel.FX_ENTRY||f.kind==VirusModel.FX_RING)drawFx(c,f);
        for(VirusModel.Shot s:model.shots){
            int col=s.kind==VirusModel.MISSILE?0xFFFFBB65:s.kind==VirusModel.SPREAD?0xFFC8A1FF:s.kind==VirusModel.FISSION?0xFFFF9D63:0xFF79FAE1;
            float speed=Math.max(1,(float)Math.hypot(s.vx,s.vy)),dx=s.vx/speed,dy=s.vy/speed,tail=s.kind==VirusModel.MISSILE?33:19;
            color((col&0xffffff)|0x44000000);paint.setStrokeCap(Paint.Cap.ROUND);paint.setStrokeWidth(s.kind==VirusModel.MISSILE?7:5);c.drawLine(s.x,s.y,s.x-dx*tail,s.y-dy*tail,paint);
            color((col&0xffffff)|0xA0000000);paint.setStrokeWidth(2);c.drawLine(s.x,s.y,s.x-dx*tail*.66f,s.y-dy*tail*.66f,paint);
            float w=s.kind==VirusModel.MISSILE?12:8,h=s.kind==VirusModel.MISSILE?24:19;
            float angle=(float)Math.toDegrees(Math.atan2(s.vx,-s.vy));art.drawAlpha(c,art.projectile(s.kind),s.x,s.y,w,h,angle,255);
        }
        if(model.laserFlash>0){float p=model.laserFlash/.23f;float w=16+10*p;color(0x2841D9FF);c.drawRect(model.laserX-w-13,44,model.laserX+w+13,model.shipY,paint);color(0x8841D9FF);c.drawRect(model.laserX-w,44,model.laserX+w,model.shipY,paint);color(0xD0A2F6FF);c.drawRect(model.laserX-7,44,model.laserX+7,model.shipY,paint);color(0xFFFFFFFF);c.drawRect(model.laserX-2,44,model.laserX+2,model.shipY,paint);}
        c.save();if(motion&&model.shake>0)c.translate((float)Math.sin(model.time*100)*Math.min(4,model.shake*12),0);
        for(VirusModel.Hazard h:model.hazards){color((h.color&0xffffff)|(h.delay>0?0x35000000:0x99000000));c.drawCircle(h.x,h.y,h.r,paint);color(h.color);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1.8f);c.drawCircle(h.x,h.y,h.r,paint);}
        for(VirusModel.Virus v:model.viruses){drawVirus(c,v);if(v.type==VirusModel.BOSS&&v.warning>0){color(0xBFFF6969);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2);c.drawCircle(v.x,v.y,v.r+9+(1-v.warning)*10,paint);if(v.bossKind==0)c.drawLine(v.x,v.y,v.aimX,v.aimY,paint);text(c,"预警 · "+VirusBoss.NAMES[v.bossKind],v.x,v.y-v.r-18,11,0xFFFF9990,true);}}
        c.restore();
        for(VirusModel.Fx f:model.fx)if(f.kind!=VirusModel.FX_GRAVITY&&f.kind!=VirusModel.FX_FROST&&f.kind!=VirusModel.FX_ENTRY&&f.kind!=VirusModel.FX_RING)drawFx(c,f);
        for(VirusModel.Burst b:model.bursts){float life=b.life/b.full;color(b.color);paint.setAlpha((int)(230*life));paint.setStrokeWidth(Math.max(1,b.r*.7f*life));c.drawLine(b.x,b.y,b.x-b.vx*.040f,b.y-b.vy*.040f,paint);c.drawCircle(b.x,b.y,b.r*life,paint);paint.setAlpha(255);}
        if(motion&&model.screenFlash>0){color(((int)(23*model.screenFlash/.24f)<<24)|0x00FFF1C2);c.drawRect(0,44,360,600,paint);}
        // Draw the real HP above decorative effects so it remains legible in dense waves.
        for(VirusModel.Virus enemy:model.viruses)drawHealth(c,enemy);
        for(VirusModel.FloatText n:model.numbers){text(c,n.text,n.x,n.y,12,(n.color&0xffffff)|((int)(255*Math.min(1,n.life*3))<<24),true);}
        if(model.state!=VirusModel.LOST)drawShip(c);
        drawHud(c);
        if(model.boost>0||model.rateBoost>0)text(c,(model.boost>0?"火力×2 ":"")+(model.rateBoost>0?"射速×2":""),180,85,15,0xFF7BFFE0,true);
        if(model.link!=0)text(c,VirusGear.EVOLUTIONS[model.link],180,101,11,0xFFB8A6FF,true);
        if(model.combo>=3){float size=Math.min(32,19+model.combo*.35f);text(c,model.combo+" 连击",180,69,size,0xFFFFDC7B,true);}
        if(suspended&&model.state==VirusModel.RUNNING){color(0xB8090F1B);c.drawRect(0,0,360,600,paint);color(Ui.PANEL);c.drawRoundRect(66,244,294,344,12,12,paint);text(c,"已暂停",180,283,26,Ui.INK,true);text(c,"点击顶部继续战斗",180,311,13,Ui.MUTED,true);}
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
    private void drawStage(Canvas c){
        color(Color.WHITE);paint.setShader(sky);c.drawRect(0,0,360,600,paint);paint.setShader(null);
        art.drawAlpha(c,art.background(model.level),180,300,360,600,0,122);
        color(Color.WHITE);paint.setShader(nebula);c.drawRect(0,42,360,600,paint);paint.setShader(null);
        for(int i=0;i<54;i++){
            float x=5+(i*97%350),y=44+(i*149%556+(motion?model.time*(i%6==0?20:8):0))%556;
            color(i%6==0?0x99B0CCFF:0x595A7AA7);
            c.drawCircle(x,y,i%6==0?1.45f:.75f,paint);
        }
        color(0x2E94A4E2);paint.setStrokeWidth(1);
        c.drawLine(12,53,28,53,paint);c.drawLine(12,53,12,68,paint);
        c.drawLine(348,53,332,53,paint);c.drawLine(348,53,348,68,paint);
        c.drawLine(12,589,28,589,paint);c.drawLine(12,589,12,574,paint);
        c.drawLine(348,589,332,589,paint);c.drawLine(348,589,348,574,paint);
    }
    private void drawHud(Canvas c){
        color(0xFA101729);c.drawRect(0,0,360,42,paint);
        text(c,"第 "+model.level+" 关",11,16,14,Ui.INK,false);
        text(c,"金币 "+compact(model.coins),11,32,11,Ui.GOLD,false);
        text(c,"护盾 "+model.shields+"   ·   技能 "+model.skillCharges,180,13,11,Ui.INK,true);
        color(0xFF34405D);c.drawRoundRect(109,19,251,25,3,3,paint);
        float progress=model.total<=0?0:Math.max(0,Math.min(1,(float)model.spawned/model.total));
        if(progress>0){color(Color.WHITE);paint.setShader(progressInk);
            c.drawRoundRect(109,19,109+142*progress,25,3,3,paint);paint.setShader(null);}
        text(c,"入场 "+model.spawned+"/"+model.total,180,37,9,Ui.MUTED,true);
        right(c,"积分 "+compact(model.score),349,16,12,Ui.INK);
        right(c,"场上 "+model.viruses.size()+" · 回流 "+model.recycleCount,349,32,10,Ui.MUTED);
        color(0xFF435074);c.drawRect(0,41,360,42,paint);
    }
    private void drawFx(Canvas c,VirusModel.Fx f){
        float p=1-f.life/f.full;
        if(f.kind==VirusModel.FX_ARC){
            float dx=f.x2-f.x,dy=f.y2-f.y,len=(float)Math.hypot(dx,dy);if(len<1)return;
            path.reset();path.moveTo(f.x,f.y);for(int i=1;i<7;i++){float t=i/7f,off=(float)Math.sin(i*2.7f+f.angle)*7*(1-p);path.lineTo(f.x+dx*t-dy/len*off,f.y+dy*t+dx/len*off);}path.lineTo(f.x2,f.y2);
            color(0x55FFE081);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(8*(1-p)+2);c.drawPath(path,paint);color(0xEAFFFFBC);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2);c.drawPath(path,paint);paint.setStyle(Paint.Style.FILL);return;
        }
        float size=f.size*(f.kind==VirusModel.FX_MUZZLE?.7f+p*.4f:.30f+p*.85f);
        if(f.kind==VirusModel.FX_RING||f.kind==VirusModel.FX_ENTRY)size=f.size*(.35f+p*.7f);
        if(f.kind==VirusModel.FX_RING||f.kind==VirusModel.FX_BLAST){color((f.color&0xffffff)|((int)(85*(1-p))<<24));c.drawCircle(f.x,f.y,size*.37f,paint);}
        float angle=f.kind==VirusModel.FX_MUZZLE||f.kind==VirusModel.FX_WING?0:f.angle+p*(f.kind==VirusModel.FX_GRAVITY?170:38);
        if(f.kind==VirusModel.FX_BLAST&&art.drawBlast(c,f.x,f.y,f.size,p,(int)f.angle))return;
        art.drawAlpha(c,art.fx(f.kind),f.x,f.y,size,size,angle,(int)(255*Math.max(0,1-p*p)));
    }
    private void drawVirus(Canvas c,VirusModel.Virus v){
        float r=v.r;int col=v.color;
        color((col&0x00FFFFFF)|0x22000000);c.drawCircle(v.x,v.y,r*1.24f,paint);
        if(v.slow>0)art.drawAlpha(c,art.fx(VirusModel.FX_FROST),v.x,v.y,r*2.6f,r*2.6f,model.time*35,120);
        art.rotated(c,art.enemy(v),v.x,v.y,r*2.15f,r*2.15f,motion?(float)Math.sin(model.time*1.5f+v.x*.03f)*8:0);
        if(v.flash>0){color(0x55FFFFFF);c.drawCircle(v.x,v.y,r*.78f,paint);}
        color(0xEB15182E);c.drawCircle(v.x,v.y,r*.54f,paint);
        color(col);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2.5f);
        c.drawArc(v.x-r*.54f,v.y-r*.54f,v.x+r*.54f,v.y+r*.54f,-90,360f*Math.max(0,Math.min(1,(float)v.hp/Math.max(1,v.maxHp))),false,paint);
        if(v.shield>0){color(0xFF94DFFF);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(3);c.drawCircle(v.x,v.y,r+3,paint);}
        if(v.type==VirusModel.BOSS)text(c,VirusBoss.NAMES[v.bossKind],v.x,v.y-r-6,12,0xFFFFD56A,true);
        if(v.type==VirusModel.HEALER)text(c,"+",v.x,v.y-r*.36f,10,0xFF49D9AA,true);
    }
    private void drawHealth(Canvas c,VirusModel.Virus v){
        String health=Integer.toString(v.hp);
        float r=v.r, size=v.hp>=10000?r*.49f:r*.70f;
        color(0xFF15172C);paint.setTypeface(hudFont);paint.setTextSize(size);paint.setTextAlign(Paint.Align.CENTER);
        paint.setStyle(Paint.Style.STROKE);paint.setStrokeJoin(Paint.Join.ROUND);paint.setStrokeWidth(Math.max(1.1f,r*.08f));
        c.drawText(health,v.x,v.y+size*.32f,paint);
        text(c,health,v.x,v.y+size*.32f,size,0xFFFFFFFF,true);
    }
    private void drawShip(Canvas c){
        float x=model.shipX,y=model.shipY;
        color(0x294ADBC9);c.drawOval(x-21,y-18,x+21,y+23,paint);if(model.invulnerable>0){color(0xFF7BFFE0);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2);c.drawCircle(x,y,22,paint);}
        if(!suspended&&motion){
            float aim=Math.max(-11f,Math.min(11f,(model.targetX-x)*.48f));
            shipTilt+=(aim-shipTilt)*.23f;
        }
        c.save();c.rotate(shipTilt,x,y);
        float pulse=motion?(float)Math.sin(model.time*25):0;
        color(0x5072DFFF);c.drawOval(x-6,y+12,x+6,y+25+pulse*3,paint);
        art.drawAlpha(c,art.fx(VirusModel.FX_FIRE),x,y+22,model.boost>0?32:19,model.boost>0?48:31,180,(int)(185+43*pulse));
        art.draw(c,art.ship(shipSkin),x,y,43,43);c.restore();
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
