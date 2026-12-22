package com.z2846852.better;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.LinearGradient;
import android.graphics.Shader;

import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;

/** Campaign renderer; all combat and settlement decisions stay outside the drawing code. */
final class VirusView extends View {
    interface Listener {void finished(VirusView view);}
    final VirusModel model=new VirusModel();
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path=new Path(); private final android.graphics.Typeface hudFont=android.graphics.Typeface.create("sans-serif-condensed",android.graphics.Typeface.BOLD);
    private final Listener listener;
    private boolean motion=android.os.Build.VERSION.SDK_INT<26||android.animation.ValueAnimator.areAnimatorsEnabled();
    private final VirusSky vista=new VirusSky();
    private final VirusArchiveArt archive;
    private final VirusReuseArenas reuseArenas;
    private final VirusReuseActorArt reuseActors;
    private final VirusReuseFx reuseFx;
    private final VirusWeaponArt weaponArt;
    private final VirusMicrolensArt microlens;
    private final VirusImpactArt impactArt=new VirusImpactArt();
    private final VirusRelayArt relayArt=new VirusRelayArt();
    private final VirusBossIntentArt bossIntent=new VirusBossIntentArt();
    private final VirusGateArt gateArt=new VirusGateArt();
    private final VirusSignalArt signalArt=new VirusSignalArt();
    private final VirusSalvageArt salvageArt=new VirusSalvageArt();
    private final VirusChallengeArt challengeArt=new VirusChallengeArt(signalArt);
    private int seenChallenge,seenCounter;
    private int seenRelay,seenStage,seenTask;
    private boolean missionHints = true;
    private int formationKey = -1;
    private String formationName = "", formationTitle = "", formationHint = "";
    private float formationUntil;
    private int seenCoreBlastAudio,seenCoreGuardAudio,pendingHaptic=-1;
    private final Runnable hapticEcho=()->{
        int kind=pendingHaptic;pendingHaptic=-1;
        if(kind>=0&&canEcho()) performHapticFeedback(kind);
    };
    private boolean canEcho(){return haptics&&!released&&!suspended&&isAttachedToWindow()&&hasWindowFocus();}
    private void cancelHapticEcho(){removeCallbacks(hapticEcho);pendingHaptic=-1;}
    private float lastHaptic=-1,downX,downY,strikeX,strikeY;
    private boolean dragging;
    private long strikeTime;
    private int strikePointer=-1, armedCore=-1;
    private static final float STEER_SLOP=4f, STRIKE_SLOP=9f;
    private static final long STRIKE_TAP_MS=330;
    private final float platformTouchSlop;
    private Runnable relayListener;
    void setRelayListener(Runnable r){relayListener=r;}
    private final Shader progressInk=new LinearGradient(108,0,252,0,0xFF9B9EF9,Ui.ACCENT,Shader.TileMode.CLAMP);
    private float shipTilt,finishTime,lastPickup=-1,pickupX,pickupY;
    private boolean released,closing;
    private Bitmap planet;
    private int zone=-1,presentationLevel=-1;
    private final float[] popupX=new float[14],popupY=new float[14];
    private final VirusHealthLayout healthLayout=new VirusHealthLayout(VirusModel.MAX_VIRUSES);
    private static final String[] BOSS_CASTS={"直线冲锋","重铸护盾","释放幼体","扇形弹幕","毒圈扩散","引力牵引","细胞修复","镜像交叉"};
    private static final float STEP=1f/120f;
    void skipMotion(boolean skip){motion=!skip;}
    void relaunch(){closing=false;notified=false;finishTime=0;prepareUntil=0;clearGesture(false);last=0;accumulator=0;invalidate();}
    private long last;
    private float accumulator,scale=1,ox,oy,lastX,lastY,displayDensity=1;
    // The top rail belongs to optional objectives; the bottom has a separate progress/status line.
    private static final float TOP_RAIL=VirusRebuildHud.TOP_RAIL,BOTTOM_RAIL=22,MIN_BOTTOM_DP=18;
    private int pointer=-1,seenKill,seenBoss,seenHit,seenFire,seenSplit,seenShield,seenSkill,seenDodge,seenArrival,seenCast,seenDamage,seenBoost,seenCrit,seenWave,shipSkin; private final int[] seenWeapons=new int[10]; private final VirusAudio audio; private final VirusArt art;
    private boolean suspended=true,notified=false,haptics=true;
    private static final long PREPARE_MS=1100;
    private long prepareUntil;
    private int shownSkillState=-1;
    private long hudUpdated;
    private VirusRebuildHud.StatusStrip statusStrip;
    private java.util.function.IntConsumer skillListener;
    void setSkillListener(java.util.function.IntConsumer listener){skillListener=listener;}
    void setStatusStrip(VirusRebuildHud.StatusStrip strip){
        statusStrip=strip;
        hudUpdated=0;
        if(getWidth()>0&&getHeight()>0) updateGeometry(getWidth(),getHeight());
    }
    private boolean compactHud(){return statusStrip!=null;}
    private void right(Canvas c,String s,float x,float y,float size,int col){color(col);paint.setTextSize(size);paint.setTypeface(hudFont);paint.setTextAlign(Paint.Align.RIGHT);c.drawText(s,x,y,paint);}
    private String compact(int value){return value>=1000000?String.format(java.util.Locale.US,"%.1fm",value/1000000f):value>=10000?String.format(java.util.Locale.US,"%.1fk",value/1000f):Integer.toString(value);}
    VirusView(Context c,Listener listener,VirusAudio audio){this(c,listener,audio,true);}
    VirusView(Context c,Listener listener,VirusAudio audio,boolean pack){
        super(c);
        this.listener=listener;
        setFocusable(true);
        this.audio=audio;
        art=new VirusArt(c,pack);
        microlens=new VirusMicrolensArt(c,pack);
        archive=pack?new VirusArchiveArt(c,this::postInvalidate):null;
        reuseArenas=pack?new VirusReuseArenas(c,this::postInvalidate):null;
        reuseActors=pack?new VirusReuseActorArt(c,this::postInvalidate):null;
        reuseFx=pack?new VirusReuseFx(c,this::postInvalidate):null;
        weaponArt=new VirusWeaponArt(c,pack);
        platformTouchSlop=ViewConfiguration.get(c).getScaledTouchSlop();
    }
    void setShipSkin(int skin){shipSkin=skin;}
    void start(int level,int power,int rate,int side,int sideLevel){
        seenCoreBlastAudio=seenCoreGuardAudio=0;cancelHapticEcho();
        presentationLevel=-1;
        formationKey = -1;
        formationUntil = 0;
        model.start(level,power,rate,side,sideLevel);seenRelay=seenStage=seenTask=seenChallenge=seenCounter=0;lastHaptic=-1;relaunch();zone=VirusOrbit.chapter(level);planet=VirusOrbit.planet(zone);art.prepareSector(zone);seenKill=seenBoss=seenHit=seenFire=seenSplit=seenShield=seenSkill=seenDodge=seenArrival=seenCast=seenDamage=seenBoost=seenCrit=seenWave=0;java.util.Arrays.fill(seenWeapons,0);
        accumulator=0;last=0;pointer=-1;shipTilt=0;suspended=false;audio.startBattle(zone,level);invalidate();
    }
    // Called after model.configure/equip so the alternate weapon and non-normal modes match.
    void preparePresentation(){
        presentationLevel=model.level;
        if(reuseArenas!=null&&VirusReuseRotation.liveArena(model.level,model.mode))reuseArenas.prepare(model.level,model.mode);
        if(reuseActors!=null)reuseActors.prepare(model.level,shipSkin);
        if(reuseFx!=null)reuseFx.prepare(model.level,model.side,model.side2);
    }
    void suspend(boolean value){if(value)cancelHapticEcho();suspended=value;prepareUntil=0;clearGesture(value);last=0;accumulator=0;invalidate();}
    void prepareResume(){
        suspend(false);
        prepareUntil=SystemClock.uptimeMillis()+PREPARE_MS;
    }
    boolean isPreparing(){return prepareUntil!=0;}
    void setHaptics(boolean value){haptics=value;if(!value)cancelHapticEcho();}
    void setMissionHints(boolean value){missionHints=value;}
    void release(){
        cancelHapticEcho();released=true;
        suspended=true;
        if(archive!=null)archive.close();
        if(reuseArenas!=null)reuseArenas.close();
        if(reuseActors!=null)reuseActors.close();
        if(reuseFx!=null)reuseFx.close();
        skillListener=null;
        relayListener=null;
        statusStrip=null;
        clearGesture(false);
        audio.leaveBattle();
    }
    void setDisplayDensity(float density){if(density>0)displayDensity=density;}
    @Override protected void onSizeChanged(int w,int h,int oldW,int oldH){
        updateGeometry(w,h);
    }
    private void updateGeometry(int w,int h){
        if(compactHud()){
            // Preserve model aspect and inverse touch transform, but reserve no height for invisible HUDs.
            scale=Math.max(.01f,Math.min(w/VirusModel.W,h/VirusModel.H));
            ox=(w-VirusModel.W*scale)*.5f;
            oy=0;
            return;
        }
        float minimumBottom=Math.min(h*.08f,MIN_BOTTOM_DP*displayDensity);
        scale=Math.max(.01f,Math.min(w/VirusModel.W,
                Math.min(h/(VirusModel.H+TOP_RAIL+BOTTOM_RAIL),(h-minimumBottom)/(VirusModel.H+TOP_RAIL))));
        float bottom=Math.max(BOTTOM_RAIL*scale,minimumBottom);
        ox=(w-VirusModel.W*scale)*.5f;
        oy=(h-(VirusModel.H+TOP_RAIL)*scale-bottom)*.5f+TOP_RAIL*scale;
    }
    private float legible(float logical,float dp){return Math.max(logical,dp*displayDensity/scale);}
    private float labelWidth(String label,float size){
        paint.setTypeface(hudFont);paint.setTextSize(size);return paint.measureText(label);
    }
    private void color(int c){paint.setColor(c);paint.setStyle(Paint.Style.FILL);paint.setShader(null);}
    private void text(Canvas c,String s,float x,float y,float size,int col,boolean center){
        color(col);paint.setTextSize(size);paint.setTypeface(hudFont);
        paint.setTextAlign(center?Paint.Align.CENTER:Paint.Align.LEFT);c.drawText(s,x,y,paint);
    }
    @Override public void onInitializeAccessibilityNodeInfo(android.view.accessibility.AccessibilityNodeInfo info){
        super.onInitializeAccessibilityNodeInfo(info);
        if(compactHud())info.setContentDescription("战场，拖动移动，主炮自动射击");
        else if(model.rebuilt&&model.plan!=null)
            info.setContentDescription(VirusRebuildHud.battleDescription(model.level,model.wave(),model.waveCount(),
                    VirusRebuildEquipment.power(model),model.remainingHp(),model.stageHp(),model.shields));
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        if(released)return;
        long now=SystemClock.uptimeMillis();
        if(!suspended&&model.state==VirusModel.RUNNING&&isPreparing()){
            // Allow evasion while the exact hazard, countdown and boost clocks stay frozen.
            if(last!=0)model.followAim(Math.min(.10f,(now-last)/1000f));
            if(now>=prepareUntil)prepareUntil=0;
        }else if(!suspended&&model.state==VirusModel.RUNNING){
            if(last!=0)accumulator+=Math.min(.10f,(now-last)/1000f);
            while(accumulator>=STEP&&model.state==VirusModel.RUNNING){model.step(STEP);accumulator-=STEP;}
            dispatchBattleEvents();
        }
        boolean win=model.state==VirusModel.WON;
        boolean done=win||model.state==VirusModel.LOST;
        if(done&&!suspended){
            if(!closing){
                closing=true;
                clearGesture(false);
                audio.play(win?VirusAudio.WIN:VirusAudio.LOSE);
                feel(win?VirusFeedback.WIN:VirusFeedback.LOSS);
            }else if(last!=0){
                finishTime+=Math.min(.10f,(now-last)/1000f);
            }
            if(!motion)finishTime=1;
        }
        last=now;
        int skillState=model.skillCharges*4+(model.canSkill(2)?1:0)+(isPreparing()?2:0);
        if(model.rebuilt){
            skillState=(suspended?2:0)|(isPreparing()?1:0);
            for(int i=0;i<3;i++){
                skillState=skillState*31+model.loadout.itemState(model,i).ordinal();
                skillState=skillState*31+model.loadout.remaining(i);
            }
            skillState=skillState*31+model.loadout.reserveState(model).ordinal();
            skillState=skillState*31+VirusRebuildHud.fitControlSeconds(model.loadout.actionSeconds(model));
        }
        if(shownSkillState!=skillState){
            shownSkillState=skillState;int charges=model.skillCharges;
            post(()->{if(isAttachedToWindow()&&skillListener!=null)skillListener.accept(charges);});
        }
        if(compactHud() && model.rebuilt && model.plan!=null && (hudUpdated==0 || now-hudUpdated>=85 || done)){
            hudUpdated=now;
            statusStrip.update(model.level,model.wave(),model.waveCount(),VirusRebuildEquipment.power(model),
                    model.remainingHp(),model.stageHp(),model.shields);
        }
        c.drawColor(Ui.BG);c.save();c.translate(ox,oy);c.scale(scale,scale);
        updateFormation();
        if(!compactHud())drawRails(c);
        boolean tactic=!done&&model.mode==VirusBalance.NORMAL&&challengeArt.hasCard(model.stageChallenge);
        int cue=signalKind(done);
        // Any actual danger (or launch/recovery) comes first. The formation uses the free rail only.
        if (cue < 0 && !done && !suspended && model.state == VirusModel.RUNNING
                && (model.rebuilt?model.wave()>1&&formationUntil>model.time
                        :VirusMissionPresentation.canShowFormation(tactic,model.wave(),formationUntil,model.time)))
            cue = VirusSignalArt.FORMATION;
        if(!compactHud()){
            if(tactic)challengeArt.drawCard(c,model.stageChallenge,motion,cue);
            if(!tactic&&cue>=0)drawSignal(c,cue);
        }
        c.clipRect(0,0,360,600);
        drawStage(c);
        microlens.environment(c,model.level,model.mode,model.shipX,model.time,motion);
        if(compactHud()&&cue>=0) drawCompactCue(c,cue);
        if(compactHud()&&!done&&model.fieldSupplyUntil>model.time&&!model.fieldSupplyHint.isEmpty()){
            float size=legible(13,11);
            float width=Math.min(292,Math.max(124,30+labelWidth(model.fieldSupplyHint,size)));
            color(0xeb113324);c.drawRoundRect(180-width*.5f,47,180+width*.5f,75,8,8,paint);
            text(c,model.fieldSupplyHint,180,66,size,0xffa4ffcf,true);
        }
        if(done)c.saveLayerAlpha(0,0,360,600,(int)(Math.max(0,1-2*finishTime)*255));
        if(reuseFx!=null)reuseFx.drawUnder(c,model,motion);
        for(VirusModel.Fx f:model.fx)if(f.kind==VirusModel.FX_GRAVITY||f.kind==VirusModel.FX_FROST||f.kind==VirusModel.FX_ENTRY||f.kind==VirusModel.FX_RING||f.kind==VirusModel.FX_STAR)drawFx(c,f);
        // Keep the flashiest weapon layers behind warnings, health and enemy silhouettes.
        int weaponLayers=0;
        for(int i=model.fx.size()-1;i>=0&&weaponLayers<14;i--){
            VirusModel.Fx f=model.fx.get(i);
            if(VirusWeaponArt.owns(f.kind)){weaponArt.draw(c,f,motion);weaponLayers++;}
        }
        impactArt.under(c,model,motion);
        if(!done){
            if(model.rebuilt)gateArt.draw(c,model,motion);
            for(VirusModel.Virus v:model.viruses)
                if(v.type==VirusModel.BOSS&&v.warning>0)bossIntent.drawBossIntent(c,v,motion);
            if(model.mode==VirusBalance.NORMAL)challengeArt.drawUnder(c,model.stageChallenge,motion);
        }
        relayArt.under(c,model,motion);
        if(motion&&model.time-lastPickup<.5f)drawPickup(c);
        for(VirusModel.Shot s:model.shots){
            boolean charged=s.kind==VirusModel.NONE&&model.boost>0;
            int col=charged?0xFFFFD569:0xFF79FAE1;
            float speed=Math.max(1,(float)Math.hypot(s.vx,s.vy)),dx=s.vx/speed,dy=s.vy/speed;
            if(s.kind==VirusModel.NONE){
                float tail=(charged?29:19)*(motion?1:.55f);
                color((col&0xffffff)|0x44000000);paint.setStrokeCap(Paint.Cap.ROUND);paint.setStrokeWidth(5);c.drawLine(s.x,s.y,s.x-dx*tail,s.y-dy*tail,paint);
                color((col&0xffffff)|0xA0000000);paint.setStrokeWidth(2);c.drawLine(s.x,s.y,s.x-dx*tail*.66f,s.y-dy*tail*.66f,paint);
            }else weaponArt.trail(c,s,dx,dy,motion);
            float w=s.kind==VirusModel.MISSILE?12:charged?10:8,h=s.kind==VirusModel.MISSILE?24:19;
            float angle=(float)Math.toDegrees(Math.atan2(s.vx,-s.vy));art.drawAlpha(c,art.projectile(s.kind),s.x,s.y,w,h,angle,255);
        }
        c.save();if(motion&&model.shake>0)c.translate((float)Math.sin(model.time*100)*Math.min(4,model.shake*12),0);
        for(VirusModel.Hazard h:model.hazards){if(h.pulse)continue;color((h.color&0xffffff)|(h.delay>0?0x35000000:0x99000000));c.drawCircle(h.x,h.y,h.r,paint);color(h.color);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1.8f);c.drawCircle(h.x,h.y,h.r,paint);}
        if(model.rebuilt)for(VirusModel.Virus v:model.viruses){
            VirusModel.Virus source=model.roles.shieldSource(v);
            if(source!=null)rebuildHud.drawShieldLink(c,source.x,source.y,v.x,v.y,v.r);
            if(compactHud() && v.tactics.healPulse>0){
                drawHealLink(c,v,v.tactics.healTargetA);
                drawHealLink(c,v,v.tactics.healTargetB);
            }
        }
        for(VirusModel.Virus v:model.viruses)drawVirus(c,v);
        c.restore();
        for(VirusModel.Fx f:model.fx)if(!VirusWeaponArt.owns(f.kind)&&!VirusImpactArt.owns(f.kind)&&f.kind!=VirusModel.FX_GRAVITY&&f.kind!=VirusModel.FX_FROST&&f.kind!=VirusModel.FX_ENTRY&&f.kind!=VirusModel.FX_RING&&f.kind!=VirusModel.FX_STAR)drawFx(c,f);
        if(!done&&model.rebuilt)salvageArt.draw(c,model,motion,missionHints);
        drawNumbers(c);
        for(VirusModel.Virus v:model.viruses)if(v.type==VirusModel.BOSS&&v.warning>0)drawBossWarning(c,v);
        // Place health and the lock-on hazard over the decorative layers.
        drawHealth(c);
        relayArt.over(c,model,motion);
        for(VirusModel.Hazard h:model.hazards)if(h.pulse)VirusPulse.draw(c,h,paint,legible(12,12),legible(1.5f,2),legible(2.6f,2));
        if(compactHud()&&!done&&!suspended) drawPriorityTarget(c);
        if(done){c.restore();drawFinish(c,win);}else drawShip(c);
        if(!compactHud())drawHud(c,tactic?cue:-1);
        if(suspended&&model.state==VirusModel.RUNNING){
            color(0xB8090F1B);c.drawRect(0,0,360,600,paint);
            signalArt.block(c,"已暂停","点击顶部继续战斗",VirusSignalArt.RECOVER);
        }
        if(model.state==VirusModel.READY)
            signalArt.block(c,"病毒大作战","拖动飞船 · 自动射击",VirusSignalArt.LAUNCH);
        if(done&&finishTime>=.95f&&!notified&&!suspended){
            notified=true;
            post(()->{if(!released){if(suspended)notified=false;else listener.finished(this);}});
        }
        c.restore();
        if(!suspended&&!notified&&(done||model.state==VirusModel.RUNNING))postInvalidateOnAnimation();
    }
    private void feel(int event){
        if(!haptics||event==VirusFeedback.NONE)return;
        // Do not bypass the user's system touch-feedback or accessibility preference.
        cancelHapticEcho();
        int sdk=android.os.Build.VERSION.SDK_INT;
        if(performHapticFeedback(VirusFeedback.androidFeedback(event,sdk))&&VirusFeedback.echoDelay(event)>0){
            pendingHaptic=VirusFeedback.echo(event,sdk);postDelayed(hapticEcho,VirusFeedback.echoDelay(event));
        }
        lastHaptic=model.time;
    }
    private void dispatchBattleEvents(){
        boolean settles=model.state!=VirusModel.RUNNING;
        boolean dodge=seenDodge!=model.dodgeWarningSerial;
        boolean arrival=seenArrival!=model.bossArrivalSerial;
        boolean cast=seenCast!=model.bossCastSerial;
        boolean damage=seenDamage!=model.damageSerial;
        boolean boss=seenBoss!=model.bossSerial;
        boolean kill=seenKill!=model.killSerial;
        boolean countered=seenCounter!=model.counterSerial;
        boolean coreBlast=seenCoreBlastAudio!=model.salvage.blastSerial;
        boolean coreGuard=seenCoreGuardAudio!=model.salvage.guardSerial;
        seenCoreBlastAudio=model.salvage.blastSerial;seenCoreGuardAudio=model.salvage.guardSerial;
        seenDodge=model.dodgeWarningSerial;seenArrival=model.bossArrivalSerial;
        seenCast=model.bossCastSerial;seenDamage=model.damageSerial;seenBoss=model.bossSerial;
        // The first audible event in this frame wins the danger window. Settlement is
        // one sound in onDraw, even when boss death, pop and win share the frame.
        if(!settles){
            if(arrival)audio.enterBoss(VirusBoss.kind(model.level));
            if(dodge){
                VirusModel.Hazard source=imminentPulse();
                audio.playAt(VirusAudio.DODGE_WARNING,source==null?0:VirusBattleGroove.pan(source.x,VirusModel.W));
            }
            else if(cast)audio.play(VirusAudio.WARNING);
            else if(arrival)audio.play(VirusAudio.BOSS_ARRIVAL);
            if(boss)audio.play(VirusAudio.BOSS);
            if(coreBlast)audio.playAt(VirusAudio.CORE_BLAST,VirusBattleGroove.pan(model.salvage.x,VirusModel.W));
            if(coreGuard)audio.playAt(VirusAudio.CORE_GUARD,VirusBattleGroove.pan(model.shipX,VirusModel.W));
        }
        VirusRelay a=model.relay;
        boolean reward=a.wave>0&&seenRelay!=a.serial;
        if(a.wave>0&&(seenTask!=a.wave||seenStage!=model.level||reward)){
            if(!settles){
                if(reward)audio.play(VirusAudio.REWARD);
                else if(seenTask>0)audio.play(VirusAudio.WAVE);
            }
            seenStage=model.level;seenTask=a.wave;seenRelay=a.serial;
            post(()->{if(!released&&relayListener!=null)relayListener.run();});
        }
        VirusStageChallenge challenge=model.stageChallenge;
        if(seenChallenge!=challenge.serial){
            seenChallenge=challenge.serial;
            if(!settles)switch(challenge.lastEvent){
                case VirusStageChallenge.EVENT_START:audio.event(VirusAudio.EVENT_READY,challenge.kind);break;
                case VirusStageChallenge.EVENT_CHECKPOINT:audio.play(VirusAudio.EVENT_CHECKPOINT);break;
                case VirusStageChallenge.EVENT_WON:audio.event(VirusAudio.EVENT_SUCCESS,challenge.kind);break;
                case VirusStageChallenge.EVENT_MISSED:audio.event(VirusAudio.EVENT_MISSED,challenge.kind);break;
                default:break;
            }
        }
        if(seenCounter!=model.counterSerial){seenCounter=model.counterSerial;if(!settles)audio.play(VirusAudio.EVENT_COUNTER);}
        if(seenFire!=model.fireSerial){seenFire=model.fireSerial;if(!settles)audio.play(VirusAudio.SHOT);}
        if(seenHit!=model.hitSerial){seenHit=model.hitSerial;if(!settles)audio.play(VirusAudio.HIT);}
        if(kill){if(motion)rememberPickup();seenKill=model.killSerial;if(!settles)audio.play(VirusAudio.POP);}
        if(seenSplit!=model.splitSerial){seenSplit=model.splitSerial;if(!settles)audio.play(VirusAudio.SPLIT);}
        if(seenCrit!=model.critSerial){seenCrit=model.critSerial;if(!settles)audio.play(VirusAudio.CRIT);}
        if(seenShield!=model.shieldSerial){seenShield=model.shieldSerial;if(!settles)audio.play(VirusAudio.SHIELD_BREAK);}
        if(seenSkill!=model.skillSerial){
            seenSkill=model.skillSerial;
            // Real shield activation is a positive cue, not the sound of losing a shield.
            if(!settles)audio.play(VirusAudioRules.skillCue(model.lastSkillKind));
        }
        if(seenBoost!=model.boostSerial){seenBoost=model.boostSerial;if(!settles)audio.play(VirusAudio.BOOST);}
        if(seenWave!=model.endlessCleared){seenWave=model.endlessCleared;if(!settles)audio.play(VirusAudio.WAVE);}
        int weapons=0;
        for(int i=1;i<seenWeapons.length;i++)if(seenWeapons[i]!=model.weaponSerial[i]){
            seenWeapons[i]=model.weaponSerial[i];weapons|=1<<i;
        }
        if(!settles){
            if(weapons!=0)audio.weapons(weapons);
            boolean risk=false;
            // Debris across the arena isn't an emergency. Only a close hazard, or a
            // descending enemy within reach of the ship, drives the double heartbeat.
            for(VirusModel.Hazard h:model.hazards){
                if(Math.hypot(h.x-model.shipX,h.y-model.shipY)<h.r+92){risk=true;break;}
            }
            if(!risk)for(VirusModel.Virus v:model.viruses){
                if(Math.hypot(v.x-model.shipX,v.y-model.shipY)<v.r+96){risk=true;break;}
            }
            audio.groove(VirusBattleGroove.mood(!model.viruses.isEmpty(),model.boost>0||model.rateBoost>0,risk,model.combo));
            feel(VirusFeedback.combatPhrase(damage,dodge,countered,coreBlast,coreGuard,boss,reward,
                    kill&&model.time-lastHaptic>.30f));
        }
    }
    private VirusModel.Hazard imminentPulse(){
        VirusModel.Hazard first=null;
        for(VirusModel.Hazard h:model.hazards)
            if(h.pulse&&h.delay>0&&(first==null||h.delay<first.delay))first=h;
        return first;
    }
    private void updateFormation() {
        int wave = model.wave();
        int key = model.rebuilt||VirusMissionPresentation.hasFormation(model.level, model.mode, wave)
                ? model.level * 8 + wave : -1;
        if (key == formationKey) return;
        formationKey = key;
        if (key < 0) {
            formationName = formationTitle = formationHint = "";
            formationUntil = 0;
        } else {
            formationName = model.rebuilt?model.plan.waves.get(wave-1).name:VirusCampaign.waveName(model.level, wave);
            formationTitle = VirusMissionPresentation.formationTitle(wave, formationName);
            formationHint = model.rebuilt?model.plan.waves.get(wave-1).hint:VirusCampaign.waveHint(model.level, wave);
            formationUntil = wave == 1 ? 0 : model.time + VirusMissionPresentation.FORMATION_SECONDS;
        }
    }

    private int signalKind(boolean done){
        if(done||suspended||model.state!=VirusModel.RUNNING)return -1;
        if(isPreparing())return VirusSignalArt.RECOVER;
        if(imminentPulse()!=null)return VirusSignalArt.DANGER;
        if(model.bossAlert>0)return VirusSignalArt.BOSS;
        if(model.mode==VirusBalance.NORMAL&&model.spawned==0)return VirusSignalArt.LAUNCH;
        if(model.mode==VirusBalance.NORMAL&&model.counterGlow>0)return VirusSignalArt.COUNTER;
        return -1;
    }
    private void drawCompactCue(Canvas c,int cue){
        switch(cue){
            case VirusSignalArt.BOSS:
                rebuildHud.drawEncounterHint(c,"首领来袭 · "+VirusBoss.NAMES[VirusBoss.kind(model.level)],0xffffd795,24);
                break;
            case VirusSignalArt.RECOVER:
                rebuildHud.drawEncounterHint(c,"恢复中 · 可先移动",0xff9edbff,558);
                break;
            case VirusSignalArt.FORMATION:
                rebuildHud.drawEncounterHint(c,formationName,0xffbbdcff,24);
                break;
            case VirusSignalArt.LAUNCH:
                String hint = model.rebuilt && missionHints ? formationHint : formationName;
                rebuildHud.drawEncounterHint(c,hint,0xffbbdcff,24);
                break;
            default:
                // Ring warnings and counter results already have an actual on-field rendering.
                break;
        }
    }

    private void drawHealLink(Canvas c,VirusModel.Virus healer,VirusModel.Virus target){
        if(target!=null&&target.hp>0)rebuildHud.drawHealLink(c,healer.x,healer.y,target.x,target.y);
    }

    private void drawPriorityTarget(Canvas c){
        if(!model.rebuilt) return;
        VirusModel.Virus focus=null;
        int rank=0, guard=0;
        boolean bait=false;
        for(VirusModel.Virus v:model.viruses) {
            if(v.hp<=0||v.y<11||v.y>505)continue;
            int kind=model.roles.guardKind(v);
            if(v.tactics.jam>0&&v.tactics.breachFlash<=0&&kind==VirusRoleCombat.GUARD_NONE)continue;
            boolean ready=model.roles.baitReady(v);
            int next=ready?8:kind==VirusRoleCombat.GUARD_CASTER||kind==VirusRoleCombat.GUARD_REAR?7
                    :v.tactics.breachFlash>0?6:v.type==VirusModel.HEALER?3:0;
            if(next>rank){focus=v;rank=next;guard=kind;bait=ready;}
            VirusModel.Virus source=model.roles.shieldSource(v);
            if(source!=null && source.y>=11 && source.y<505 && rank<4) {
                focus=source;rank=4;guard=model.roles.guardKind(source);bait=false;
            }
        }
        if(focus==null) return;
        String callout;
        int ink;
        if(bait){callout="靠近诱爆";ink=0xffffad83;}
        else if(guard==VirusRoleCombat.GUARD_CASTER){callout="绕侧破盾";ink=0xff87e8ff;}
        else if(guard==VirusRoleCombat.GUARD_REAR){callout="靠近治疗者";ink=0xff92f8c5;}
        else if(focus.tactics.breachFlash>0){callout="破防 · 集火";ink=0xffffd795;}
        else if(focus.type==VirusModel.SHIELD){callout="先打盾源";ink=0xff87e8ff;}
        else {callout="先打治疗";ink=0xff92f8c5;}
        if(guard==VirusRoleCombat.GUARD_CASTER){
            float left=focus.x-96, right=focus.x+96;
            boolean canLeft=left>=23, canRight=right<=337;
            float side=canLeft&&(!canRight||model.shipX<=focus.x)?left:right;
            // Each slot is inside the real 230-unit range and beyond the side threshold.
            rebuildHud.drawFlankSlot(c,focus.x,focus.y,side,Math.min(480,focus.y+132),ink);
        }
        rebuildHud.drawPriorityTarget(c,focus.x,focus.y,focus.r,callout,ink);
    }

    private void drawSignal(Canvas c,int cue){
        switch(cue){
            case VirusSignalArt.BOSS:
                signalArt.card(c,cue,"首领来袭",VirusBoss.NAMES[VirusBoss.kind(model.level)]+" · 准备迎战",
                        model.bossAlert/1.25f,true,motion);break;
            case VirusSignalArt.DANGER:
                VirusModel.Hazard hazard=imminentPulse();
                if(hazard!=null)signalArt.card(c,cue,"红圈锁定","沿侧边拖动 · 离开红圈",
                        hazard.delay/Math.max(.01f,hazard.lead),true,motion);
                break;
            case VirusSignalArt.RECOVER:
                signalArt.card(c,cue,"继续作战","缓冲中 · 可以提前拖动避险",
                        (prepareUntil-last)/(float)PREPARE_MS,true,motion);break;
            case VirusSignalArt.COUNTER:
                signalArt.card(c,cue,"干净闪避","寒霜反击弹已发射",model.counterGlow/1.05f,true,motion);break;
            case VirusSignalArt.FORMATION:
                signalArt.formation(c, formationTitle,
                        missionHints ? formationHint : "新敌群入场",
                        VirusMissionPresentation.remaining(formationUntil, model.time),
                        VirusOrbit.LIGHT[VirusOrbit.chapter(model.level)], motion);
                break;
            default:
                float opening=model.rebuilt?model.plan.waves.get(0).spawns.get(0).atMs/1000f
                        :VirusBalance.launchDelay(model.level,model.mode);
                float remaining=model.rebuilt?Math.max(0,opening-model.planClock):model.spawnClock;
                String mission=model.rebuilt?model.plan.name:VirusBalance.title(model.level);
                signalArt.card(c,cue,"第 "+model.level+" 关 · "+mission,
                        VirusMissionPresentation.entryLine((int)Math.ceil(remaining),formationName),
                        remaining/Math.max(.01f,opening),true,motion);
        }
    }
    private void drawRails(Canvas c){
        if(model.rebuilt){
            rebuildHud.drawLoadout(c,model.loadout.remaining(0),model.loadout.remaining(1),model.loadout.remaining(2),
                    model.loadout.actionName(model),
                    model.loadout.hasFollow(model)?0:model.loadout.reserveRemaining(),model.loadout.reserveCooldown(),
                    !suspended&&!isPreparing()&&model.loadout.canFireReserve(model));
        }else{
            float y=-50;
            boolean streak=model.combo>=3;
            text(c,"积分 "+compact(model.score),11,y,9,Ui.MUTED,false);
            text(c,streak?model.combo+" 连击":VirusBalance.MODES[model.mode],180,y,
                    9,streak?Ui.GOLD:Ui.MUTED,true);
            right(c,"最高连击 "+model.peakCombo,349,y,9,Ui.MUTED);
        }

        // Reserve room in physical dp as well as logical units on a short/split screen.
        float available=(getHeight()-oy)/scale-VirusModel.H;
        float base=VirusModel.H+Math.min(available*.53f,Math.max(11,9*displayDensity/scale));
        if(isPreparing()){
            long remaining=Math.max(0,prepareUntil-last);
            int tenths=(int)((remaining+99)/100);
            String cue="恢复 "+(tenths/10)+"."+(tenths%10)+"秒 · 可移动";
            float size=legible(12,11);
            size*=Math.min(1,226/Math.max(1,labelWidth(cue,size)));
            text(c,cue,11,base+size*.33f,size,0xFFCAF4FF,false);
            float fraction=VirusModel.clamp(remaining/(float)PREPARE_MS,0,1);
            float start=248,end=349,stroke=legible(3,2);
            signalArt.meter(c,start,base,end,stroke,fraction,VirusSignalArt.VIOLET,motion);
            return;
        }
        int ticks=model.kills%12;
        boolean power=(model.kills/12)%2==0;
        int ink=power?Ui.GOLD:Ui.ACCENT;
        String left="再击破 "+(12-ticks)+" 只",right=power?"火力 ×2":"射速 ×2";
        float size=legible(11,10),span=labelWidth(left,size)+labelWidth(right,size);
        size*=Math.min(1,204/Math.max(1,span));
        text(c,left,11,base+size*.33f,size,Ui.MUTED,false);
        right(c,right,349,base+size*.33f,size,ink);
        float start=11+labelWidth(left,size)+11,end=349-labelWidth(right,size)-11;
        float step=(end-start)/12,stroke=legible(2,1.35f);
        for(int i=0;i<12;i++){
            float x=start+i*step;
            color(i<ticks?ink:0xFF32435E);
            c.drawRoundRect(x,base-stroke,x+step*.74f,base+stroke,2,2,paint);
        }
    }
    private void rememberPickup(){
        if(model.time-lastPickup<.21f)return;
        for(int i=model.fx.size()-1;i>=0;i--){
            VirusModel.Fx f=model.fx.get(i);
            if(VirusImpactArt.isKill(f.kind)&&f.y>=44){
                lastPickup=model.time;pickupX=f.x;pickupY=f.y;return;
            }
        }
    }
    private void drawPickup(Canvas c){
        float t=(model.time-lastPickup)*2;
        float x=pickupX+(38-pickupX)*t*t,y=pickupY+(28-pickupY)*t,r=4+(1-t)*2;
        color(0x66FFF141);c.drawCircle(x,y,r+3,paint);
        color(0xFFFFC23F);c.drawCircle(x,y,r,paint);
        color(0xFFFFF4C7);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1.2f);
        c.drawCircle(x,y,r,paint);c.drawLine(x,y-2,x,y+2,paint);
    }
    private void drawFinish(Canvas c,boolean win){
        float p=VirusModel.clamp((finishTime-.10f)/.80f,0,1),x=model.shipX,y=model.shipY;
        if(win&&motion&&p<1){
            float distance=(98+y)*p*p;
            c.save();c.translate(0,-distance);
            impactArt.thrust(c,x,y,p);
            drawShip(c);
            c.restore();
        }else if(!win){
            if(motion&&p<.18f)drawShip(c);
            impactArt.outage(c,x,y,p,motion);
        }
        impactArt.ceremony(c,win,win?null:model.damageSummary(),finishTime,motion);
    }
    private void drawStage(Canvas c){
        int nextZone=VirusOrbit.chapter(model.level);
        if(nextZone!=zone){
            zone=nextZone;
            planet=VirusOrbit.planet(zone);
            art.prepareSector(zone);
        }
        if(model.level!=presentationLevel){
            if(presentationLevel>=1)audio.nextSector(zone,model.level);
            preparePresentation();
        }
        // Both styles remain playable. Art is always behind gameplay and HUD.
        boolean liveField=reuseArenas!=null&&VirusReuseRotation.liveArena(model.level,model.mode);
        if(liveField&&reuseArenas.draw(c,model.level,model.mode,model.shipX,model.time,motion))return;
        // Pending live deco never competes with an expensive decode of a throwaway legacy bitmap.
        if(!liveField&&archive!=null)archive.prepare(model.level);
        boolean painted=!liveField&&archive!=null&&archive.draw(c,model.level,model.shipX,motion);
        if(!painted)vista.draw(c,model,motion);
        if(!painted&&planet!=null){
            float drift=motion?(float)Math.sin(model.time*.09f)*28:0;
            float parallax=motion?(180-model.shipX)*.048f:0;
            art.drawAlpha(c,planet,(model.level%2==1?279:83)+parallax,175+drift,429,290,0,156);
        }
        // Preserve the old lightweight atmosphere when the material pack is
        // disabled. The bundled layer is behind even the earliest threat marks.
        if(art.drawSector(c))return;
        for(int i=0;i<75;i++){
            float x=5+(i*97%350),y=44+(i*149%556+(motion?model.time*(i%6==0?36:9):0))%556;
            color(i%6==0?0x99B0CCFF:0x595A7AA7);
            c.drawCircle(x,y,i%6==0?1.45f:.75f,paint);
        }
        color(0x2E94A4E2);paint.setStrokeWidth(1);
        c.drawLine(12,53,28,53,paint);c.drawLine(12,53,12,68,paint);
        c.drawLine(348,53,332,53,paint);c.drawLine(348,53,348,68,paint);
        c.drawLine(12,589,28,589,paint);c.drawLine(12,589,12,574,paint);
        c.drawLine(348,589,332,589,paint);c.drawLine(348,589,348,574,paint);
    }
    private final VirusRebuildHud rebuildHud=new VirusRebuildHud();
    private void drawHud(Canvas c,int concurrentCue){
        if(model.rebuilt){
            rebuildHud.drawCombat(c,model.level,model.wave(),model.waveCount(),
                    VirusRebuildEquipment.power(model),model.remainingHp(),model.stageHp(),model.shields);
            return;
        }
        signalArt.hud(c);
        text(c,"第 "+model.level+" 关",10,16,13,Ui.INK,false);
        text(c,"金币 "+compact(model.coins),10,28,10,Ui.GOLD,false);
        VirusModel.Virus boss=null;
        for(VirusModel.Virus v:model.viruses)if(v.type==VirusModel.BOSS){boss=v;break;}
        int left=model.viruses.size()+Math.max(0,model.total-model.spawned);
        float progress=boss==null?(float)model.kills/Math.max(1,model.kills+left):(float)boss.hp/boss.maxHp;
        String title=boss==null?"第 "+model.wave()+" / 3 波   ·   剩余 "+left
                :VirusBoss.NAMES[boss.bossKind]+"   "+Math.max(1,(int)(100*progress))+"%";
        // A selected tactic must stay visible until Boss entry. Share its existing HUD header
        // for urgent signals instead of replacing the card or covering enemies.
        if(concurrentCue==VirusSignalArt.BOSS)
            signalArt.secondary(c,"首领来袭 · "+VirusBoss.NAMES[VirusBoss.kind(model.level)],concurrentCue,106,13);
        else if(concurrentCue==VirusSignalArt.DANGER)
            signalArt.secondary(c,"红圈锁定 · 立即横移",concurrentCue,106,13);
        else if(concurrentCue==VirusSignalArt.COUNTER)
            signalArt.secondary(c,"干净闪避 · 寒霜反击",concurrentCue,106,13);
        else if (boss == null && model.state == VirusModel.RUNNING && !formationTitle.isEmpty()) {
            // The very shallow score rail clips tall glyphs on short screens. Use the existing
            // central status cell, with remaining target count below its progress bar.
            float size = 12.5f * Math.min(1, 152 / Math.max(1, labelWidth(formationTitle, 12.5f)));
            text(c, formationTitle, 175, 13, size,
                    VirusOrbit.LIGHT[VirusOrbit.chapter(model.level)], true);
            right(c, "剩余 " + left, 251, 31, 9, Ui.MUTED);
        } else text(c,title,175,13,11,boss==null?Ui.INK:Ui.GOLD,true);
        color(0xFF34405D);c.drawRoundRect(98,18,252,23,3,3,paint);
        if(progress>0){
            color(0xFFFF8763);
            if(boss==null)paint.setShader(progressInk);
            c.drawRoundRect(98,18,98+154*progress,23,3,3,paint);
        }
        right(c,"护盾 "+model.shields+"   技能 "+model.skillCharges,351,15,11,model.shields<=0?0xFFFFAD90:Ui.ACCENT);
        right(c,"击破 "+model.kills,351,28,10,Ui.INK);
        drawActiveTimers(c);
    }
    private static void clock(StringBuilder into,String name,float remaining){
        if(remaining<=0)return;
        if(into.length()>0)into.append("  ");
        into.append(name).append(' ').append((int)Math.ceil(remaining)).append('s');
    }
    private void drawActiveTimers(Canvas c){
        VirusRelay a=model.relay;
        if(model.boost<=0&&model.rateBoost<=0&&model.invulnerable<=0
                &&a.scatter<=0&&a.laser<=0&&a.wing<=0&&a.bolt<=0){
            String status=(model.link!=0?VirusGear.EVOLUTIONS[model.link]:"支援 "+a.stageSuccess+" / 3")
                    +"  ·  回流 "+model.recycleCount;
            text(c,status,180,39,10,Ui.MUTED,true);
            return;
        }
        StringBuilder manual=new StringBuilder(32),support=new StringBuilder(40);
        clock(manual,"火力",model.boost);
        clock(manual,"射速",model.rateBoost);
        clock(manual,"无敌",model.invulnerable);
        clock(support,"散射",a.scatter);
        clock(support,"光棱",a.laser);
        clock(support,"僚机",a.wing);
        clock(support,"雷暴",a.bolt);
        String left=manual.toString(),right=support.toString();
        float gap=left.isEmpty()||right.isEmpty()?0:11, size=11;
        float span=labelWidth(left,size)+labelWidth(right,size);
        size*=Math.min(1,(338-gap)/Math.max(1,span));
        float leftWidth=labelWidth(left,size),rightWidth=labelWidth(right,size);
        float x=(360-leftWidth-rightWidth-gap)*.5f;
        if(!left.isEmpty())text(c,left,x,39,size,Ui.ACCENT,false);
        if(!right.isEmpty())text(c,right,x+leftWidth+gap,39,size,Ui.GOLD,false);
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
        float squash=motion?v.flash*2.8f:0;
        if(motion&&v.type==VirusModel.FAST){
            color(0x635eb8ff);paint.setStrokeWidth(5);
            c.drawLine(v.x,v.y,v.x-v.vx*.20f,v.y-v.vy*.20f,paint);
        }
        color((col&0x00FFFFFF)|0x22000000);c.drawCircle(v.x,v.y,r*1.24f,paint);
        if(v.slowed())art.drawAlpha(c,art.fx(VirusModel.FX_FROST),v.x,v.y,r*2.6f,r*2.6f,model.time*35,120);
        if(model.rebuilt)microlens.role(c,v,model.time,motion);
        if(reuseActors==null||!reuseActors.drawEnemy(c,v,model.time,motion))
            art.rotated(c,art.enemy(v),v.x,v.y,r*2.32f*(1+squash),r*2.32f*(1-squash),motion?(float)Math.sin(model.time*1.5f+v.x*.03f)*8:0);
        if(!compactHud()||v.type==VirusModel.BOSS){
            color(0xEB15182E);c.drawCircle(v.x,v.y,r*.54f,paint);
            color(col);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2.5f);
            c.drawArc(v.x-r*.54f,v.y-r*.54f,v.x+r*.54f,v.y+r*.54f,-90,360f*Math.max(0,Math.min(1,(float)v.hp/Math.max(1,v.maxHp))),false,paint);
        }
        if(v.shield>0){color(0xFF94DFFF);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(3);c.drawCircle(v.x,v.y,r+3,paint);}
        if(v.type==VirusModel.BOSS){
            color(Ui.GOLD);paint.setStrokeWidth(1.8f);paint.setStyle(Paint.Style.STROKE);
            float spin=motion?model.time*49:0;
            for(int i=0;i<5;i++)c.drawArc(v.x-r-7,v.y-r-7,v.x+r+7,v.y+r+7,spin+i*72,43,false,paint);
        }
        if(model.rebuilt)rebuildHud.drawEnemyTactics(c,v.x,v.y,v.r,
                v.type==VirusModel.HEALER,v.type==VirusModel.SHIELD,v.type==VirusModel.EXPLOSIVE,
                model.roles.shieldSource(v)!=null,Math.max(v.tactics.healPulse,v.tactics.healed),
                v.tactics.charge,v.tactics.blastX,v.tactics.blastY,VirusRoleCombat.BLAST_RADIUS,motion);
        else if(v.type==VirusModel.HEALER)text(c,"+",v.x,v.y-r*.36f,10,0xFF49D9AA,true);
        if(model.rebuilt&&v.tactics.jam>0&&(v.type==VirusModel.SHIELD||v.type==VirusModel.HEALER||v.type==VirusModel.EXPLOSIVE)){
            float ring=r+5;
            color(0xCB80F8F4);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2.4f);
            for(int i=0;i<4;i++)c.drawArc(v.x-ring,v.y-ring,v.x+ring,v.y+ring,i*90+18,34,false,paint);
        }
    }
    private void drawNumbers(Canvas c){
        int used=0;
        for(int i=model.numbers.size()-1;i>=0&&used<popupX.length;i--){
            VirusModel.FloatText n=model.numbers.get(i);
            if(n.y<55||Math.abs(n.x-model.shipX)<45&&Math.abs(n.y-model.shipY)<32)continue;
            boolean clear=true;
            for(VirusModel.Virus enemy:model.viruses){
                if(Math.abs(enemy.x-n.x)<enemy.r+12&&Math.abs(enemy.y-n.y)<enemy.r+3){clear=false;break;}
            }
            for(int j=0;clear&&j<used;j++)if(Math.abs(popupX[j]-n.x)<38&&Math.abs(popupY[j]-n.y)<15)clear=false;
            if(!clear)continue;
            popupX[used]=n.x;popupY[used++]=n.y;
            String value=model.rebuilt?VirusRebuildHud.compact(model.displayHp(n.amount)):compact(n.amount);
            int alpha=(int)(255*Math.min(1,n.life*5));
            text(c,value,n.x,n.y,11,(alpha<<24)|0xffdf8b,true);
        }
    }
    private void drawBossWarning(Canvas c,VirusModel.Virus v){
        float radius=v.r+8+v.warning*10;
        color(0xffff826e);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2);
        c.drawCircle(v.x,v.y,radius,paint);
        float x=VirusModel.clamp(v.x,54,306),y=v.y-radius>74?v.y-radius-15:v.y+radius+15;
        color(0xec6a1939);c.drawRoundRect(x-42,y-11,x+42,y+11,11,11,paint);
        String cast=v.bossKind==6&&v.casts>=4?"定向抛射":model.rebuilt&&v.bossKind==2?"分裂追弹":BOSS_CASTS[v.bossKind];
        text(c,"!  "+cast,x,y+4,12,0xffffe6af,true);
    }
    private void drawHealth(Canvas c){
        healthLayout.clear();
        // Keep the boss readable if its escort enters the same small region.
        for(VirusModel.Virus v:model.viruses)if(v.type==VirusModel.BOSS)drawHealth(c,v);
        for(VirusModel.Virus v:model.viruses)if(v.type!=VirusModel.BOSS){
            if(compactHud())rebuildHud.drawEnemyLife(c,v.x,v.y,v.r,v.hp,v.maxHp);
            else drawHealth(c,v);
        }
    }
    private void drawHealth(Canvas c,VirusModel.Virus v){
        if(v.y<44||v.y>596)return;
        String health=model.rebuilt?VirusRebuildHud.compact(model.displayHp(v.hp)):Integer.toString(v.hp);
        float r=v.r,size=Math.min(.74f*r,Math.max(8,1.74f*r/health.length()));
        paint.setTypeface(hudFont);paint.setTextSize(size);
        if(!healthLayout.place(v.x,v.y,r,size,paint.measureText(health)))return;
        float x=healthLayout.x,y=healthLayout.baseline;
        if(healthLayout.compact){
            color(0xF015172C);c.drawRoundRect(x-8,y-2,x+8,y+2,2,2,paint);
            color(0xFFF0Faff);
            c.drawRoundRect(x-7,y-1,x-7+14*VirusModel.clamp((float)v.hp/Math.max(1,v.maxHp),0,1),y+1,1,1,paint);
            return;
        }
        if(Math.hypot(x-v.x,y-size*.32f-v.y)>7){
            color(0xB8CDDEF4);paint.setStrokeWidth(1);
            c.drawLine(v.x,v.y,x,y-size*.32f,paint);
        }
        color(0xFF15172C);paint.setTextAlign(Paint.Align.CENTER);
        paint.setStyle(Paint.Style.STROKE);paint.setStrokeJoin(Paint.Join.ROUND);paint.setStrokeWidth(Math.max(1.1f,r*.08f));
        c.drawText(health,x,y,paint);
        text(c,health,x,y,size,0xFFFFFFFF,true);
    }
    private void drawShip(Canvas c){
        float x=model.shipX,y=model.shipY;
        color(0x294ADBC9);c.drawOval(x-21,y-18,x+21,y+23,paint);
        if(model.invulnerable>0||model.shields>0){
            boolean invulnerable=model.invulnerable>0;
            float r=invulnerable?25:21,spin=motion?model.time*86:0;
            color(invulnerable?0xFF7BFFE0:0xA6745FFF);
            paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(invulnerable?2.1f:1.3f);
            for(int i=0;i<3;i++)c.drawArc(x-r,y-r,x+r,y+r,spin+i*120,invulnerable?105:67,false,paint);
        }
        if(!suspended&&motion){
            float aim=Math.max(-11f,Math.min(11f,(model.targetX-x)*.48f));
            shipTilt+=(aim-shipTilt)*.23f;
        }
        vista.wake(c,model,motion,shipTilt);
        float recoil=motion&&model.shotClock>0?Math.min(1,model.shotClock*7)*1.5f:0;
        c.save();c.rotate(shipTilt,x,y);c.translate(0,recoil);
        float pulse=motion?(float)Math.sin(model.time*25):0;
        color(0x5072DFFF);c.drawOval(x-6,y+12,x+6,y+25+pulse*3,paint);
        art.drawAlpha(c,art.fx(VirusModel.FX_FIRE),x,y+22,model.boost>0?32:19,model.boost>0?48:31,180,(int)(185+43*pulse));
        if(reuseActors==null||!reuseActors.drawShip(c,x,y,shipSkin,model.time,motion,model.boost>0))
            art.draw(c,art.ship(shipSkin),x,y,49,49);
        c.restore();
    }
    private void clearGesture(boolean stopSteering){
        if(stopSteering&&pointer>=0)model.aim(model.shipX,model.shipY);
        pointer=strikePointer=armedCore=-1;
        dragging=false;
    }
    private float strikeSlop(){return Math.max(STRIKE_SLOP*scale,platformTouchSlop);}
    private void trackSteering(float x,float y){
        if(!dragging){
            // trackStrike already checked the original tap anchor, including after a thumb handoff.
            if(pointer==strikePointer&&strikePointer>=0)return;
            if(Math.hypot(x-downX,y-downY)<=STEER_SLOP*scale)return;
            dragging=true;
            if(strikePointer==pointer)strikePointer=-1;
        }
        model.aim(model.targetX+(x-lastX)/scale,model.targetY+(y-lastY)/scale);
        lastX=x;lastY=y;
    }
    private boolean insideField(float x,float y){
        return x>=ox&&x<=ox+VirusModel.W*scale&&y>=oy+44*scale&&y<=oy+VirusModel.H*scale;
    }
    private void armStrike(MotionEvent e,int index){
        strikePointer=armedCore=-1;
        float x=e.getX(index),y=e.getY(index);
        if(isPreparing()||!insideField(x,y))return;
        if(model.rebuilt&&model.salvage.accepts((x-ox)/scale,(y-oy)/scale))
            armedCore=model.salvage.serial;
        if(armedCore>=0||model.relay.open&&model.relay.kind==VirusRelay.STRIKE){
            strikePointer=e.getPointerId(index);strikeX=x;strikeY=y;strikeTime=e.getEventTime();
        }
    }
    private void trackStrike(MotionEvent e){
        if(strikePointer<0)return;
        int i=e.findPointerIndex(strikePointer);
        if(i<0||e.getEventTime()-strikeTime>STRIKE_TAP_MS||Math.hypot(e.getX(i)-strikeX,e.getY(i)-strikeY)>strikeSlop())strikePointer=-1;
    }
    private void commitStrike(MotionEvent e,int index){
        if(e.getPointerId(index)!=strikePointer)return;
        strikePointer=-1;
        float x=e.getX(index),y=e.getY(index);
        if(e.getEventTime()-strikeTime<=STRIKE_TAP_MS&&Math.hypot(x-strikeX,y-strikeY)<=strikeSlop()&&insideField(x,y)){
            // A claimed/expired pod is a consumed tap, not a different relay strike.
            if(armedCore>=0)model.salvage.detonate(model,armedCore);
            else model.relay.tap(model,(x-ox)/scale,(y-oy)/scale);
        }
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        if(released||suspended||model.state!=VirusModel.RUNNING)return true;
        int action=e.getActionMasked(),index=e.getActionIndex();
        switch(action){
            case MotionEvent.ACTION_DOWN:
                clearGesture(false);
                pointer=e.getPointerId(index);
                downX=lastX=e.getX(index);downY=lastY=e.getY(index);
                armStrike(e,index);
                break;
            case MotionEvent.ACTION_POINTER_DOWN:
                // An intentional second-thumb tap fires on release; resting a thumb isn't a strike.
                if(e.getPointerCount()==2)armStrike(e,index);
                break;
            case MotionEvent.ACTION_MOVE:
                trackStrike(e);
                int i=e.findPointerIndex(pointer);
                if(i>=0)trackSteering(e.getX(i),e.getY(i));
                break;
            case MotionEvent.ACTION_POINTER_UP:
                trackStrike(e);
                if(e.getPointerId(index)==pointer){
                    trackSteering(e.getX(index),e.getY(index));
                    commitStrike(e,index);
                    // Preserve a genuine pending tap on a remaining thumb. Re-anchor only steering.
                    pointer=-1;dragging=false;
                    int next=index==0?1:0;
                    if(next<e.getPointerCount()){
                        pointer=e.getPointerId(next);
                        downX=lastX=e.getX(next);downY=lastY=e.getY(next);
                    }
                }else commitStrike(e,index);
                break;
            case MotionEvent.ACTION_UP:
                trackStrike(e);
                if(e.getPointerId(index)==pointer)trackSteering(e.getX(index),e.getY(index));
                commitStrike(e,index);
                boolean click=!dragging;
                clearGesture(false);
                if(click)performClick();
                break;
            case MotionEvent.ACTION_CANCEL:
                clearGesture(true);
                break;
            default:break;
        }
        return true;
    }
    @Override public boolean performClick(){super.performClick();return true;}
}
