package com.z2846852.better;

import java.util.ArrayList;
import java.util.Random;

/** Fixed-step, device-independent simulation. No Android or rendering dependency. */
final class VirusModel {
    static final float W=360, H=600, SHIP_R=11;
    static final int MAX_VIRUSES=120,MAX_SHOTS=520,MAX_PARTICLES=520,MAX_FX=96;
    static final int FX_BLAST=0,FX_RING=1,FX_STAR=2,FX_MUZZLE=3,FX_ARC=4,FX_GRAVITY=5,FX_FROST=6,FX_FIRE=7,FX_SHIELD=8,FX_ENTRY=9,FX_WING=10,FX_COMBO=11;
    // Separate passive side-weapon signatures from the effects shared by skill and relay.
    static final int FX_SIDE=12,FX_MISSILE_POP=21,FX_FISSION_POP=22,FX_SHIELD_BREAK=23,FX_BOSS_RUPTURE=24;
    static final int NONE=0, SPREAD=1, MISSILE=2, LASER=3, CHAIN=4, GRAVITY=5, FROST=6, FISSION=7, TURRET=8, BLADE=9;
    static final int BASIC=0,FAST=1,HEAVY=2,SPLIT=3,HEALER=4,SHIELD=5,EXPLOSIVE=6,BOSS=7,SUMMONER=8;
    static final int READY=0, RUNNING=1, WON=2, LOST=3;
    static final int[] COLORS={0xFFFE6B91,0xFF9F83FF,0xFFFFBD59,0xFF49D9AA,0xFF5EB8FF};
    final VirusSalvageCore salvage=new VirusSalvageCore();
    final VirusRelay relay=new VirusRelay();
    final VirusStageChallenge stageChallenge=new VirusStageChallenge();
    static final int DAMAGE_UNKNOWN=0,DAMAGE_PULSE=1,DAMAGE_CONTACT=2,DAMAGE_BOSS=3,DAMAGE_EXPLOSIVE=4,DAMAGE_GATE=5;
    final VirusRoleCombat roles=new VirusRoleCombat();
    final VirusRebuildEquipment.Run loadout=new VirusRebuildEquipment.Run();
    boolean rebuilt;
    VirusStagePlan plan;
    int planWave, planCursor, waveDamageAtStart;
    float planClock, fieldSupplyUntil;
    String fieldSupplyHint="";
    long healthUnit=1, unspawnedHp;
    int expeditionPressure=1;
    int damageSerial,counterSerial,lastDamage,dodgeWarningSerial,bossArrivalSerial,bossCastSerial;
    int lastSkillKind=-1;
    float counterGlow;
    static final class Virus {
        float x,y,vx,vy,r,flash,courseTime;
        int course, escortGroup;
        final VirusRoleCombat.Tactics tactics=new VirusRoleCombat.Tactics();
        final VirusGateFormation gate=new VirusGateFormation();
        boolean escortSignal;
        int hp,maxHp,depth,color,type=0,shield=0,phase=0,bossKind=0,casts=0,passes=0; float reserveIce;
        boolean slowed() { return slow>0||reserveIce>0; }
        float skillClock=3,slow=0,warning=0,aimX,aimY;
        Virus(float x,float y,float vx,float vy,float r,int hp,int depth,int color){
            this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.r=r;
            this.hp=this.maxHp=hp;this.depth=depth;this.color=color;
        }
    }
    static final class Shot {
        float x,y,vx,vy,r; int damage,kind; boolean charged;
        Shot(float x,float y,float vx,float vy,float r,int damage,int kind){
            this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.r=r;this.damage=damage;this.kind=kind;
        }
    }
    static final class Burst {
        float x,y,vx,vy,life,full,r; int color;
        Burst(float x,float y,float vx,float vy,float life,float r,int color){
            this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.life=this.full=life;this.r=r;this.color=color;
        }
    }
    static final class Hazard {
        boolean pulse,counterPulse,counterTouched; float lead;
        int damageAtPlacement;
        float x,y,vx,vy,r,life,delay,grow; int color;
        Hazard(float x,float y,float vx,float vy,float r,float life,float delay,float grow,int color){this.x=x;this.y=y;this.vx=vx;this.vy=vy;this.r=r;this.life=life;this.delay=delay;this.grow=grow;this.color=color;}
    }
    /** One short, summed damage popup per target, not one string per projectile. */
    static final class FloatText {
        final Virus source; final float x;
        float y,life=.46f; int amount; String text; final int color=0xFFFFE49B;
        FloatText(Virus source,int damage){
            this.source=source;x=clamp(source.x,22,W-22);y=source.y-source.r-6;amount=damage;text=Integer.toString(damage);
        }
    }
    private void recordDamage(Virus v,int damage){
        if(damage<=0||v.y<58)return;
        for(int i=numbers.size()-1;i>=0;i--){
            FloatText n=numbers.get(i);
            if(n.source==v){n.amount=(int)Math.min(Integer.MAX_VALUE,(long)n.amount+damage);return;}
        }
        if(numbers.size()<14)numbers.add(new FloatText(v,damage));
    }
    static final class Fx {
        final int kind,color; final float x,y,x2,y2,size,full,angle; float life;
        Fx(int kind,int color,float x,float y,float x2,float y2,float size,float life,float angle){this.kind=kind;this.color=color;this.x=x;this.y=y;this.x2=x2;this.y2=y2;this.size=size;this.life=this.full=life;this.angle=angle;}
    }
    private final ArrayList<Virus> detonations=new ArrayList<>();
    final ArrayList<Fx> fx=new ArrayList<>();
    float pulseClock,bossAlert; boolean bossAnnounced; int volley;
    int recycleCount; float screenFlash;
    final ArrayList<Hazard> hazards=new ArrayList<>();
    final ArrayList<FloatText> numbers=new ArrayList<>();
    final ArrayList<Virus> viruses=new ArrayList<>();
    final ArrayList<Shot> shots=new ArrayList<>();
    final ArrayList<Burst> bursts=new ArrayList<>();
    final Random random=new Random(), effects=new Random();
    int level=1,power=1,rate=1,sideLevel=1,side=NONE;
    int state=READY,coins=0,score=0,kills=0,spawned=0,total=0,combo=0;
    int hitSerial=0,killSerial=0,bossSerial=0,side2=0,side2Level=1,mode=0,coreBonus=0,shields=0,skillCharges=3,peakCombo=0;
    float side2Clock,boost,rateBoost,invulnerable,shake,linkClock; boolean assist=false;
    int endlessCleared,link,critSerial,gearCrit,gearRate,gearCooldown,gearLife,maxShields,maxSkills;
    int fireSerial,splitSerial,shieldSerial,skillSerial,warningSerial,boostSerial; final int[] weaponSerial=new int[10]; long endlessGold;
    float shipX=W/2,shipY=H-65,targetX=shipX,targetY=shipY;
    float spawnClock,shotClock,sideClock,time,comboClock;
    static int cost(int upgradeLevel){return VirusBalance.cost(upgradeLevel);}
    static int unlock(int type){return VirusBalance.unlock(type);}
    static int reward(int level,boolean win,int coins){return VirusBalance.reward(level,win,coins,VirusBalance.NORMAL);}
    static int hpFor(int level,int depth){return VirusBalance.hp(level)*(depth==2?4:depth==1?2:1);}
    static float clamp(float x,float low,float high){return Math.max(low,Math.min(high,x));}
    void start(int level,int power,int rate,int side,int sideLevel){
        this.level=VirusBalance.limit(level,1,VirusBalance.MAX_STAGE);this.power=VirusBalance.limit(power,1,VirusBalance.MAX_UPGRADE);
        this.rate=VirusBalance.limit(rate,1,VirusBalance.MAX_UPGRADE);this.side=side>=0&&side<VirusBalance.WEAPONS.length&&this.level>=unlock(side)?side:NONE;
        this.sideLevel=VirusBalance.limit(sideLevel,1,VirusBalance.MAX_UPGRADE);side2=NONE;side2Level=1;mode=0;coreBonus=0;shields=1;skillCharges=3;peakCombo=0;bossSerial=0;side2Clock=boost=rateBoost=invulnerable=shake=0;
        random.setSeed(81731L*this.level+91);
        detonations.clear();viruses.clear();shots.clear();bursts.clear();hazards.clear();numbers.clear();fx.clear();bossAlert=0;pulseClock=VirusBalance.firstPulse(this.level,mode);bossAnnounced=false;volley=0;recycleCount=0;screenFlash=0;endlessCleared=link=critSerial=gearCrit=gearRate=gearCooldown=gearLife=0;endlessGold=0;linkClock=0;maxShields=1;maxSkills=3;
        coins=score=kills=spawned=combo=0;hitSerial=killSerial=0;fireSerial=splitSerial=shieldSerial=skillSerial=warningSerial=boostSerial=0;lastSkillKind=-1;java.util.Arrays.fill(weaponSerial,0);
        total=VirusBalance.count(this.level);spawnClock=VirusBalance.launchDelay(this.level,mode);shotClock=sideClock=time=comboClock=0;
        shipX=targetX=W/2;shipY=targetY=H-65;state=RUNNING;relay.start();stageChallenge.reset(this.level);
        damageSerial=counterSerial=lastDamage=dodgeWarningSerial=bossArrivalSerial=bossCastSerial=0;counterGlow=0;
        salvage.reset();
        roles.reset();fieldSupplyUntil=0;fieldSupplyHint="";
        if(rebuilt) primePlan(false);
    }
    void configure(int mode,int side2,int lv2,int coreBonus,boolean assist){
        this.mode=VirusBalance.limit(mode,0,4);this.side2=side2!=side&&unlock(side2)<=level?side2:NONE;side2Level=VirusBalance.limit(lv2,1,VirusBalance.MAX_UPGRADE);this.coreBonus=VirusBalance.limit(coreBonus,0,45);this.assist=assist;shields=assist?2:1;
        if(time==0f&&spawned==0){
            spawnClock=VirusBalance.launchDelay(level,this.mode);
            pulseClock=VirusBalance.firstPulse(level,this.mode);
        }
        if(mode==VirusBalance.ENDLESS)total=VirusBalance.count(level);maxShields=shields;maxSkills=skillCharges;
        if(rebuilt&&time==0f&&spawned==0)primePlan(false);
    }
    void equip(VirusGear.Stats s){coreBonus=Math.min(150,coreBonus+s.damage);gearCrit=Math.min(75,s.crit);gearRate=s.rate;gearCooldown=Math.min(55,s.cooldown);gearLife=s.life;shields+=s.shield;skillCharges+=s.skills;maxShields=shields;maxSkills=skillCharges;link=VirusGear.evolution(side,side2,sideLevel,side2Level);}
    int damageRoll(int damage){if(gearCrit>0&&random.nextInt(100)<gearCrit){critSerial++;return damage*2;}return damage;}
    boolean canSkill(int kind){
        if(state!=RUNNING||skillCharges<=0||kind<0||kind>2)return false;
        // Don't charge repeatedly for replacing a full shield with the same shield.
        // The two additive boosts retain their existing stacking behaviour.
        return kind!=2||invulnerable<2.25f;
    }
    void skill(int kind){if(!canSkill(kind))return;skillCharges--;lastSkillKind=kind;skillSerial++;effect(kind==2?FX_SHIELD:FX_COMBO,shipX,shipY,132,.65f,0xFF79FAE1);if(kind==0){boost+=6;}else if(kind==1){rateBoost+=6;}else{invulnerable=Math.max(invulnerable,2.5f);for(Virus v:viruses){float dx=v.x-shipX,dy=v.y-shipY;float len=Math.max(1,(float)Math.hypot(dx,dy));v.vx+=dx/len*180;v.vy+=dy/len*180;}explode(shipX,shipY,0xFF79FAE1,35);}}
    void aim(float x,float y){targetX=clamp(x,SHIP_R+3,W-SHIP_R-3);targetY=clamp(y,44,H-18);}
    int wave(){return rebuilt&&plan!=null?planWave+1:spawned==0?1:1+Math.min(2,(spawned-1)/waveSize());}
    int waveCount(){return rebuilt&&plan!=null?plan.waves.size():3;}
    int tacticalLesson(){
        return rebuilt&&plan!=null?plan.waves.get(planWave).encounter:VirusStagePlan.LESSON_NONE;
    }
    boolean isTacticalWave(){return tacticalLesson()!=VirusStagePlan.LESSON_NONE;}
    int supportWaveCount(){
        if(!rebuilt||plan==null)return 3;
        int available=0;
        for(VirusStagePlan.Wave wave:plan.waves)if(wave.encounter==VirusStagePlan.LESSON_NONE)available++;
        return available;
    }
    long displayHp(long simulationHp){return Math.max(0L,simulationHp)*healthUnit;}
    long stageHp(){return plan==null?0:plan.totalHp*expeditionPressure;}
    long remainingHp(){
        long hp=unspawnedHp;
        for(Virus v:viruses)hp+=displayHp(v.hp);
        return hp;
    }
    private void primePlan(boolean rapid){
        int cycleStage=level<=VirusBalance.MAX_STAGE?Math.max(1,level)
                :VirusBalance.MAX_STAGE-29+(level-VirusBalance.MAX_STAGE-1)%30;
        expeditionPressure=level>VirusBalance.MAX_STAGE
                ?2+Math.min(14,(level-VirusBalance.MAX_STAGE-1)/30):1;
        plan=VirusStagePlan.plan(cycleStage,mode);
        healthUnit=VirusStagePlan.hpUnit(cycleStage);
        spawned=planWave=planCursor=0;total=plan.enemyCount;unspawnedHp=stageHp();
        planClock=rapid?-.40f:0;
        waveDamageAtStart=damageSerial;
    }
    private void plannedSpawns(float dt){
        VirusStagePlan.Wave phase=plan.waves.get(planWave);
        if(planCursor>=phase.spawns.size()){
            if(!viruses.isEmpty()||roles.hasPendingBlasts()||planWave+1>=plan.waves.size())return;
            refillFieldSupply(damageSerial==waveDamageAtStart);
            waveDamageAtStart=damageSerial;
            planWave++;planCursor=0;planClock=0;hazards.clear();
            if(isTacticalWave())relay.suspendTactical();
            effect(FX_ENTRY,W/2,65,130,.55f,TYPE_COLORS[planWave%TYPE_COLORS.length]);
            return;
        }
        planClock+=dt;
        while(planCursor<phase.spawns.size()){
            VirusStagePlan.Spawn entry=phase.spawns.get(planCursor);
            if(planClock*1000f<entry.atMs||viruses.size()>=42)return;
            if(entry.role==BOSS){
                if(!bossAnnounced){
                    bossAnnounced=true;bossAlert=1.25f;warningSerial++;bossArrivalSerial++;
                    effect(FX_RING,W/2,54,168,bossAlert,VirusBoss.COLORS[VirusBoss.kind(level)]);
                    return;
                }
                if(bossAlert>0)return;
            }
            spawnPlanned(entry);
            unspawnedHp-=entry.hp*expeditionPressure;planCursor++;spawned++;
        }
    }
    private void refillFieldSupply(boolean clean){
        if(!clean)return;
        int repair=loadout.remaining(0),jam=loadout.remaining(1),phase=loadout.remaining(2);
        float cooldown=loadout.reserveRemaining();
        loadout.onWaveCleared(true);
        String added=loadout.remaining(1)>jam?"干扰 +1":loadout.remaining(2)>phase?"相位 +1"
                :loadout.remaining(0)>repair?"修复 +1":loadout.reserveRemaining()<cooldown-.01f?"副武器冷却缩短":"";
        if(!added.isEmpty()){fieldSupplyHint="无伤补给 · "+added;fieldSupplyUntil=time+1.55f;}
    }
    String tacticalRetryHint(){
        switch(tacticalLesson()){
            case VirusStagePlan.LESSON_PURSUIT:return "下一次：拖向绿色医疗体，往上追近再打，别只扫前排。";
            case VirusStagePlan.LESSON_FLANK:return "下一次：沿蓝线找盾源，从侧面靠近再回身射击，或用干扰断线。";
            case VirusStagePlan.LESSON_BAIT:return "下一次：靠近橙核，把爆圈引向重壳；锁定后先退出圈。";
            default:return "";
        }
    }
    private void spawnPlanned(VirusStagePlan.Spawn entry){
        int type=entry.role;
        float r=type==BOSS?41:type==HEAVY?26:type==FAST?12:type==SHIELD?18:type==HEALER?16:type==EXPLOSIVE?17:15;
        float base=77+Math.min(level,65)*.42f;
        float roleScale=type==FAST?1.36f:type==HEAVY?.76f:type==HEALER?.92f:type==SHIELD?.90f:type==BOSS?.62f:1f;
        float speed=base*entry.speedScale*roleScale;
        float x=clamp(W*entry.lane,r,W-r);
        Virus v=new Virus(x,42-r,entry.drift,speed,r,(int)(entry.hp/healthUnit)*expeditionPressure,0,TYPE_COLORS[type]);
        v.type=type;
        v.tactics.lesson=entry.encounter;
        v.escortGroup=entry.group;
        VirusStagePlan.Wave wave=plan.waves.get(planWave);
        if(planCursor==wave.gateSlot)v.gate.pattern=wave.gatePattern;
        if(type==BOSS){
            v.bossKind=VirusBoss.kind(level);v.color=VirusBoss.COLORS[v.bossKind];v.skillClock=1.10f;
        }
        viruses.add(v);
    }
    private int waveSize(){return level==1?9:(total+2)/3;}
    private int role(int formation,int col,int row){
        if(level%5==0&&spawned==total-1)return BOSS;
        if(mode==VirusBalance.CHALLENGE)return SPLIT;
        if(level==1)return spawned%6==4?SPLIT:BASIC;
        boolean lead=col==0;
        if(formation==VirusBalance.RUSH&&lead)return FAST;
        if(formation==VirusBalance.FISSION&&lead)return SPLIT;
        if(formation==VirusBalance.FORT&&lead)return row%2==1&&level>=13?SHIELD:HEAVY;
        if(formation==VirusBalance.ORBIT&&lead)return row%2==1&&level>=21?SUMMONER:HEALER;
        if(formation==VirusBalance.FAN&&lead)return EXPLOSIVE;
        if(formation==VirusBalance.PINCER&&lead&&level>=3)return row%2==0?SPLIT:FAST;
        if(level>=21&&row%4==2&&col==1)return SUMMONER;
        if(level>=13&&row%4==3&&col==1)return SHIELD;
        if(level>=11&&row%5==4&&col==2)return HEALER;
        if(level>=9&&row%4==1&&col==2)return HEAVY;
        if(level>=6&&row%3==2&&col==2)return EXPLOSIVE;
        if(level>=3&&spawned%5==2)return FAST;
        if(spawned%4==1)return SPLIT;
        return BASIC;
    }
    private int formationForNextSpawn(){
        if(mode!=VirusBalance.NORMAL)return VirusBalance.route(level);
        return VirusCampaign.formation(level,1+Math.min(2,spawned/waveSize()));
    }
    void spawn(){spawn(0,1,formationForNextSpawn());}
    private void spawn(int col,int n,int formation){
        int row=volley;
        int type=level%5==0&&spawned==total-1?BOSS:mode==VirusBalance.NORMAL
                ?VirusCampaign.role(level,formation,col,row,n,spawned):role(formation,col,row);
        int depth=type==SPLIT?(level>=12&&spawned%11==3?2:1):0;
        float r=type==BOSS?43:type==HEAVY?27:type==SPLIT?(depth==2?30:23):type==FAST?12:15;
        float speed=type==FAST?1.6f:type==HEAVY?.66f:type==BOSS?.55f:1;
        speed*=mode==VirusBalance.HARD?1.12f:mode==VirusBalance.NIGHTMARE?1.22f:VirusBalance.fallSpeed(level,mode);
        float vy=(76+random.nextFloat()*30+Math.min(level,60)*.55f)*speed;
        int slot=row%2==0?col:n-col-1;
        float u=(slot+.5f)/n-.5f;
        float x=W*(u+.5f),drop=Math.abs(u)*115,vx=(random.nextFloat()-.5f)*55;
        switch(formation){
            case VirusBalance.FAN: vx=u*132;drop=Math.abs(u)*125;break;
            case VirusBalance.PINCER: x+=Math.signum(u)*26;vx=-u*180;drop=70-Math.abs(u)*120;break;
            case VirusBalance.RUSH: drop=col*23;vx=(row%2==0?1:-1)*(type==FAST?92:40);break;
            case VirusBalance.FISSION: vx=slot%2==0?62:-62;drop=slot%2*42;break;
            case VirusBalance.FORT: x+=(row%2==0?1:-1)*20;vx=(row%2==0?-22:22);drop=col==0?0:35;break;
            case VirusBalance.ORBIT: vx=(row%2==0?1:-1)*(52+col*6);drop=col==0?74:Math.abs(u)*59;break;
            case VirusCampaign.GATE:
                // A visible empty side for the entire approaching line, alternating
                // every two volleys. No hazardous wall is teleported onto the player.
                x=(row/2%2==0?32f:143f)+188f*(slot+.5f)/n;
                vx=row/2%2==0?8:-8;drop=5+col%2*20;break;
            case VirusCampaign.CONVOY:
                x=(row%2==0?110f:250f)+u*130;vx=row%2==0?24:-24;
                drop=col*21;break;
            case VirusCampaign.BRAID:
                x=180f+u*278;vx=-Math.signum(u)*63f;
                drop=slot%2*58;break;
            case VirusCampaign.COMETS:
                if(col==0)x=row%2==0?64f:296f;
                else x+=row%2==0?23:-23;
                vx=(row%2==0?1:-1)*(col==0?74:28);drop=col*25;break;
            case VirusCampaign.GUARD:
                x=180f+u*184;vx=row%2==0?-17:17;drop=col*13+(col==n-1?29:0);break;
            case VirusCampaign.BLOOM:
                x=180f+u*168;vx=u*63;drop=Math.abs(u)*94;break;
        }
        if(level==1&&mode==VirusBalance.NORMAL&&row==0&&n==3&&slot!=1){
            // One low-pressure practice wave: the first side targets reward sweeping
            // instead of drifting through the stationary centre firing lane.
            x=slot==0?78:282;vx=0;
        }
        x=clamp(x,r,W-r);
        if(type==BOSS){x=W/2;vx=random.nextBoolean()?27:-27;drop=0;}
        double mult=type==BOSS?VirusBoss.healthMult(VirusBoss.kind(level)):type==HEAVY?3:type==SPLIT?1.8:type==FAST?.7:type==HEALER?1.4:1;
        double hpScale=type==BOSS?1:.9+random.nextFloat()*.2;
        int hp=Math.max(1,(int)(VirusBalance.hp(level)*mult*VirusBalance.difficulty(mode)*VirusBalance.endlessScale(level)*hpScale));
        Virus v=new Virus(x,44-r-2-drop,vx,vy,r,hp,depth,TYPE_COLORS[type]);v.type=type;
        if(formation==VirusCampaign.BRAID&&type!=BOSS){
            // They visibly curve in and then peel out. Impulses are additive,
            // so frost, repulsion, and collisions never get overwritten.
            v.course=u<0?1:-1;
        }
        if(n>1&&(formation==VirusCampaign.CONVOY&&level>=11||formation==VirusCampaign.GUARD&&level>=13)&&type!=BOSS){
            v.escortGroup=row+1;
            v.escortSignal=type==HEALER||type==SUMMONER;
        }
        if(type==SHIELD)v.shield=hp/2;
        if(type==BOSS){v.bossKind=VirusBoss.kind(level);v.color=VirusBoss.COLORS[v.bossKind];v.skillClock=.94f;if(v.bossKind==3)v.depth=2;}
        viruses.add(v);spawned++;
    }
    private static final int[] TYPE_COLORS={0xFFFE6B91,0xFF5EB8FF,0xFFFFBD59,0xFF9F83FF,0xFF49D9AA,0xFF7BD8FF,0xFFFF7546,0xFFFFD56A,0xFFDF78EF};
    int populationBudget(){int cost=0;for(Virus v:viruses)cost+=1<<Math.min(2,v.depth);return cost;}
    void spawnBatch(){
        if(level%5==0&&spawned==total-1){
            if(!bossAnnounced){
                bossAnnounced=true;bossAlert=1.25f;warningSerial++;bossArrivalSerial++;
                effect(FX_RING,W/2,54,168,bossAlert,VirusBoss.COLORS[VirusBoss.kind(level)]);
                spawnClock=bossAlert;return;
            }
            if(bossAlert>0||viruses.size()>=76||populationBudget()>MAX_VIRUSES-4){spawnClock=.2f;return;}
            spawn();
            if(stageChallenge.pendingBossReward){
                stageChallenge.pendingBossReward=false;
                applyTactic(stageChallenge.choice);
            }
            return;
        }
        int waveBefore=wave(),end=Math.min(total,(spawned/waveSize()+1)*waveSize());
        if(level%5==0)end=Math.min(total-1,end);
        int n=spawned==0?VirusBalance.opening(level,mode):VirusBalance.batch(level,mode);
        n=Math.min(n,Math.min(end-spawned,VirusBalance.pressure(level,mode)-viruses.size()));
        if(n<=0||populationBudget()>MAX_VIRUSES-4){spawnClock=.24f;return;}
        int formation=formationForNextSpawn();
        int row=volley;
        for(int i=0;i<n&&populationBudget()<=MAX_VIRUSES-4;i++)spawn(i,n,formation);
        volley++;
        spawnClock=VirusBalance.interval(level,wave(),mode)
                *(mode==VirusBalance.NORMAL?VirusCampaign.beat(level,formation,row):1f);
        if(spawned==end&&end<total)spawnClock+=VirusBalance.waveBreath(level,mode);
        if(waveBefore!=wave())effect(FX_ENTRY,W/2,62,116,.48f,TYPE_COLORS[wave()]);
    }
    void effect(int kind,float x,float y,float size,float life,int color){effect(kind,x,y,x,y,size,life,color);}
    void effect(int kind,float x,float y,float x2,float y2,float size,float life,int color){if(fx.size()>=MAX_FX)fx.remove(0);fx.add(new Fx(kind,color,x,y,x2,y2,size,life,effects.nextFloat()*360));}
    void shoot(float x,float y,float vx,float vy,int damage,int kind){
        if(shots.size()<MAX_SHOTS)shots.add(new Shot(x,y,vx,vy,kind==MISSILE?4:2.8f,damage,kind));
    }
    void fire(){
        fireSerial++;
        int damage=scaled(mainShotDamage());
        int count=rebuilt?VirusRebuildBalance.lanes(power):VirusBalance.lanes(power);
        if(!isTacticalWave())relay.spread(this,damage);
        effect(FX_MUZZLE,shipX,shipY-13,29+count*3,.12f,0xFF78F5FF);
        for(int i=0;i<count;i++){
            float d=i-(count-1)*.5f;
            shoot(shipX+d*7,shipY-12,d*(rebuilt?23:32),-570,damage,NONE);
        }
    }
    int mainShotDamage(){return rebuilt?VirusRebuildBalance.main(power):VirusBalance.mainDamage(power);}
    int automaticDamage(int rank){return rebuilt?VirusRebuildBalance.side(rank):VirusBalance.damage(rank);}
    float shotCadence(){return rebuilt?VirusRebuildBalance.cadence(rate):VirusBalance.fireRate(rate);}
    float automaticCooldown(int which,boolean second){
        if(rebuilt)return VirusRebuildBalance.cooldown(which,second);
        return second?.66f:which==LASER?1.0f:which==MISSILE?.78f:.50f;
    }
    int scaled(int damage){return Math.max(1,(int)(damage*(1+coreBonus/100.0)*(boost>0?2:1)));}
    void fireSide(){fireWeapon(side,sideLevel);}
    private void weaponEffect(int side,float x,float y,float size,float life,int color){
        weaponSerial[side]++;
        effect(FX_SIDE+side-1,x,y,size,life,color);
    }
    private static final float BLADE_RADIUS=65f, BLADE_READY_RECHECK=.025f;
    private boolean bladeInRange(){
        for(Virus v:viruses){
            float dx=v.x-shipX,dy=v.y-shipY;
            if(v.y+v.r>=44&&dx*dx+dy*dy<=BLADE_RADIUS*BLADE_RADIUS)return true;
        }
        return false;
    }
    void fireWeapon(int side,int sideLevel){
        if(side==BLADE&&!bladeInRange())return;
        int damage=scaled(automaticDamage(sideLevel));
        if(side==SPREAD){int n=rebuilt?(sideLevel>=40?3:2):(sideLevel>=20?5:3);for(int i=-n;i<=n;i++)shoot(shipX,shipY-13,i*59,-470,damage,SPREAD);weaponEffect(side,shipX,shipY-13,72,.29f,0xFFC8A1FF);}
        else if(side==MISSILE){int n=rebuilt?(sideLevel>=35?4:2):(sideLevel>=20?6:4);for(int i=0;i<n;i++){float q=i-(n-1)*.5f;shoot(shipX+q*9,shipY-9,q*42,-330,damage*2,MISSILE);}weaponEffect(side,shipX,shipY-9,48,.24f,0xFFFFB45C);}
        else if(side==LASER){
            weaponSerial[side]++;
            // Freeze the rendered beam's endpoints at the instant damage is resolved.
            effect(FX_SIDE+side-1,shipX,shipY,shipX,44,15,.31f,0xFF59E6FF);
            for(int i=viruses.size()-1;i>=0;i--){
                Virus v=viruses.get(i);
                if(v.y+v.r>=44&&v.y<shipY&&Math.abs(v.x-shipX)<v.r+15)hit(i,damage*3);
            }
        }else if(side==CHAIN||side==GRAVITY||side==FROST||side==FISSION||side==TURRET||side==BLADE){
            if(side==TURRET){for(int i=-2;i<=2;i++)if(i!=0)shoot(shipX+i*13,shipY-10,i*17,-460,damage*2,TURRET);weaponEffect(side,shipX,shipY-10,88,.30f,0xFF7BFFAA);return;}
            if(side==FISSION){for(int i=-3;i<=3;i++)shoot(shipX,shipY-12,i*68,-440,damage,FISSION);weaponEffect(side,shipX,shipY-12,76,.32f,0xFFFF8A69);return;}
            Virus target=null;float nearest=Float.MAX_VALUE;for(Virus v:viruses){if(v.y+v.r<44)continue;float d=(float)Math.hypot(v.x-shipX,v.y-shipY);if(d<nearest){target=v;nearest=d;}}
            if(target==null)return;float x=target.x,y=target.y;
            if(side==BLADE){x=shipX;y=shipY;}
            int max=side==CHAIN?(sideLevel>=25?7:sideLevel>=10?5:3):70;float radius=side==GRAVITY?105:side==FROST?78:side==BLADE?BLADE_RADIUS:95;
            if(side!=CHAIN)weaponEffect(side,x,y,radius*2,side==BLADE?.41f:.58f,side==FROST?0xFF83DEFF:0xFFC8A1FF);
            else weaponSerial[side]++;
            for(int i=viruses.size()-1;i>=0&&max>0;i--){Virus v=viruses.get(i);if(v.y+v.r<44||Math.hypot(v.x-x,v.y-y)>radius)continue;max--;if(side==CHAIN)effect(FX_SIDE+side-1,shipX,shipY-10,v.x,v.y,12,.27f,0xFFFFE480);if(side==GRAVITY){v.vx+=(x-v.x)*1.4f;v.vy+=(y-v.y)*1.4f;}if(side==FROST)v.slow=2.8f;explode(v.x,v.y,side==FROST?0xFF83DEFF:0xFFC8A1FF,4);hit(i,side==CHAIN?damage*2:damage);}
        }
    }
    void hit(int index,int damage){
        Virus v=viruses.get(index);
        if(rebuilt&&roles.blocksHit(this,v))return;
        if(v.shield>0){int used=Math.min(v.shield,damage);v.shield-=used;damage-=used;}
        damage=damageRoll(damage);v.hp-=damage;v.flash=.055f;hitSerial++;recordDamage(v,damage);
        if(rebuilt&&damage>0)v.gate.damage(this,v,damage);
        if(v.hp>0){if(hitSerial%3==0)effect(FX_STAR,v.x,v.y,Math.max(14,v.r*.85f),.15f,0xFFFFFFFF);return;}
        viruses.remove(index);kills++;killSerial++;combo++;comboClock=1.5f;
        coins=(int)Math.min(Integer.MAX_VALUE,(long)coins+(v.type==BOSS?20:v.depth+1));score=(int)Math.min(Integer.MAX_VALUE,(long)score+v.maxHp+combo);peakCombo=Math.max(peakCombo,combo);shake=v.type==BOSS?.45f:v.depth>0?.10f:shake;
        if(v.type==BOSS)bossSerial++;
        if(v.escortSignal){
            for(Virus other:viruses){
                if(other.escortGroup!=v.escortGroup)continue;
                other.slow=Math.max(other.slow,1.3f);
                if(other.y+other.r>=44)effect(FX_RING,other.x,other.y,other.r*3.1f,.42f,0xFF72F5CB);
            }
        }
        if(kills%12==0){boostSerial++;effect(FX_COMBO,shipX,shipY,112,.6f,0xFFFFD578);if((kills/12)%2==0)rateBoost=Math.max(rateBoost,rebuilt?1.5f:3);else boost=Math.max(boost,rebuilt?1.5f:3);}
        explode(v.x,v.y,v.color,v.type==BOSS?88:v.depth==2?40:v.depth==1?30:15);
        effect(v.type==BOSS?FX_BOSS_RUPTURE:FX_BLAST,v.x,v.y,v.type==BOSS?190:v.r*3.1f,v.type==BOSS?.70f:.34f,v.color);
        effect(FX_RING,v.x,v.y,v.type==BOSS?220:v.r*4.4f,v.type==BOSS?.75f:.42f,v.color);
        if(v.type!=BOSS&&v.depth>0)effect(FX_STAR,v.x,v.y,v.r*3.2f,.30f,0xFFFFFFFF);
        if(v.depth>0){splitSerial++;
            int depth=v.depth-1;float r=depth==1?22:12;
            for(int sign=-1;sign<=1;sign+=2){
                float x=clamp(v.x+sign*r*.60f,r,W-r),y=clamp(v.y,r+44,H-r);
                Virus child=new Virus(x,y,v.vx*.45f+sign*78,Math.max(35,Math.abs(v.vy)*.7f+sign*28),r,Math.max(1,v.maxHp/3),depth,v.color);child.type=depth>0?SPLIT:BASIC;viruses.add(child);
            }
        }
        if(rebuilt){roles.onKilled(this,v);salvage.onBreak(this,v);}
        else if(v.type==EXPLOSIVE)detonations.add(v);
        if(!rebuilt&&v.type==EXPLOSIVE||v.type==BOSS){for(Virus other:viruses){if(Math.hypot(other.x-v.x,other.y-v.y)<95){other.vx+=(other.x-v.x)*2;other.vy+=(other.y-v.y)*2;other.slow=1;}}}
    }
    void hazard(float x,float y,float vx,float vy,float r,float life,float delay,float grow,int color){
        if(hazards.size()<60)hazards.add(new Hazard(x,y,vx,vy,r,life,delay,grow,color));
    }
    private void placePulse(float x,float y,float radius,float delay,boolean counter){
        if(hazards.size()>=60)return;
        Hazard h=new Hazard(x,y,0,0,radius,delay+.24f,delay,0,0xFFFF5179);
        h.pulse=true;h.lead=delay;h.counterPulse=counter;h.damageAtPlacement=damageSerial;hazards.add(h);
    }
    // A fixed target gives the player time to move out of the danger area.
    private void pulseTick(float dt){
        if(level<3||bossAnnounced||spawned>=total||invulnerable>0)return;
        pulseClock-=dt;
        if(pulseClock>0)return;
        boolean hard=mode==VirusBalance.HARD||mode==VirusBalance.NIGHTMARE;
        float lead=VirusBalance.pulseLead(level,mode);
        float radius=level<=5?31:hard?44:37;
        if(hazards.size()<60){
            placePulse(shipX,shipY,radius,lead,mode==VirusBalance.NORMAL);
            if(mode==VirusBalance.NIGHTMARE&&level>=6)
                placePulse(shipX<180?shipX+103:shipX-103,shipY,26,lead,false);
            warningSerial++;dodgeWarningSerial++;
        }
        pulseClock=level<=5?5.65f:hard?5.4f:7.5f;
    }
    void minion(Virus v,int count,int hp){
        for(int i=0;i<count&&viruses.size()<76&&populationBudget()<MAX_VIRUSES;i++){
            double a=i*6.283/count+v.casts*.6;float dx=(float)Math.cos(a),dy=(float)Math.sin(a);
            viruses.add(new Virus(clamp(v.x+dx*40,14,W-14),clamp(v.y+dy*40,58,H-14),dx*100,dy*100,14,Math.max(1,hp),0,v.color));
        }
    }
    void bossTick(Virus v,float dt){
        boolean enraged=v.hp<v.maxHp/2;
        if(enraged&&v.phase==0){v.phase=1;explode(v.x,v.y,v.color,30);v.skillClock=Math.min(v.skillClock,1.3f);}
        if(rebuilt && v.gate.bossTurn(this,v))return;
        if(v.warning>0){
            v.warning-=dt;if(v.warning>0)return;
            v.casts++;float dx=v.aimX-v.x,dy=v.aimY-v.y,len=Math.max(1,(float)Math.hypot(dx,dy));
            switch(v.bossKind){
                case 0:v.vx=dx/len*(enraged?235:185);v.vy=dy/len*(enraged?235:185);break;
                case 1:v.shield=Math.min(v.maxHp/4,Math.max(v.shield,v.maxHp/7));break;
                case 2:
                    if(rebuilt){for(int i=-1;i<=1;i++){double a=Math.atan2(dy,dx)+i*.49;hazard(v.x,v.y,(float)Math.cos(a)*145,(float)Math.sin(a)*145,10,3.2f,.22f,0,v.color);}}
                    else if(v.casts<=7)minion(v,enraged?3:2,v.maxHp/20);
                    break;
                case 3:for(int i=0;i<4;i++){double a=Math.atan2(dy,dx)+(i-1.5)*.40;hazard(v.x,v.y,(float)Math.cos(a)*125,(float)Math.sin(a)*125,8,3.2f,.12f,0,v.color);}break;
                case 4:hazard(v.x,v.y,0,0,18,2.6f,.3f,38,v.color);break;
                case 5:for(Virus o:viruses)if(o!=v){o.vx+=(v.x-o.x)*1.6f;o.vy+=(v.y-o.y)*1.6f;}aim(shipX+(v.x-shipX)*.25f,shipY+(v.y-shipY)*.25f);hazard(v.x,v.y,0,0,48,1.8f,.2f,0,v.color);break;
                case 6:if(v.casts<=4)v.hp=Math.min(v.maxHp,v.hp+v.maxHp/12);else hazard(v.x,v.y,dx/len*125,dy/len*125,11,3,.1f,0,v.color);break;
                case 7:if(!rebuilt&&v.casts<=5)minion(v,2,v.maxHp/24);for(int i=0;i<4;i++){double a=i*Math.PI/2+v.casts*.45;hazard(v.x,v.y,(float)Math.cos(a)*155,(float)Math.sin(a)*155,7,3,.15f,0,v.color);}break;
                default:break;
            }
            v.skillClock=VirusBoss.interval(v.bossKind,enraged);return;
        }
        if(v.skillClock<=0){warningSerial++;bossCastSerial++;effect(FX_RING,v.x,v.y,v.r*3.3f,.94f,v.color);v.warning=.94f;v.aimX=shipX;v.aimY=shipY;}
    }
    void synergy(float dt){
        if(link==0)return;linkClock-=dt;if(linkClock>0)return;linkClock=link==4?3.5f:2.4f;
        int damage=scaled(automaticDamage(Math.min(sideLevel,side2Level)));
        if(link==1){effect(FX_FIRE,shipX,shipY-40,140,.6f,0xFFFFA369);for(int i=-7;i<=7;i++)shoot(shipX,shipY-12,i*55,-480,damage*2,FISSION);}
        else if(link==4){effect(FX_SHIELD,shipX,shipY,115,.6f,0xFF7BFFAA);for(int i=-3;i<=3;i++)shoot(shipX+i*14,shipY-12,i*40,-440,damage*2,TURRET);invulnerable=Math.max(invulnerable,.6f);}
        else if(!viruses.isEmpty()){
            Virus t=viruses.get(0);for(Virus o:viruses)if(o.hp>t.hp)t=o;float x=t.x,y=t.y;effect(link==2?FX_FROST:FX_GRAVITY,x,y,228,.8f,link==2?0xFF83DEFF:0xFFB49CFF);
            for(int i=viruses.size()-1;i>=0;i--){Virus o=viruses.get(i);if(o.y+o.r<44||Math.hypot(o.x-x,o.y-y)>110)continue;
                o.slow=2; if(link==3){o.vx+=(x-o.x)*1.8f;o.vy+=(y-o.y)*1.8f;}
                explode(o.x,o.y,link==2?0xFF83DEFF:0xFFB49CFF,5);hit(i,damage*3);}
        }
    }
    boolean takeHit(){return takeHit(DAMAGE_UNKNOWN);}
    boolean takeHit(int cause){
        if(invulnerable>0)return false;
        lastDamage=cause;
        damageSerial++;explode(shipX,shipY,0xFFFFE9AA,48);if(shields>0)effect(FX_SHIELD_BREAK,shipX,shipY,96,.45f,0xFF9FFAFF);
        if(shields>0){shieldSerial++;shields--;invulnerable=2+gearLife*.012f;return false;}state=LOST;return true;
    }
    String damageSummary(){
        switch(lastDamage){
            case DAMAGE_PULSE:return "被锁定红圈击中";
            case DAMAGE_CONTACT:return "撞上病毒";
            case DAMAGE_GATE:return "留在闸阵锁定的光带内";
            case DAMAGE_BOSS:return "被首领技能击中";
            case DAMAGE_EXPLOSIVE:return "进入了爆裂体的引爆范围";
            default:return "机体受损";
        }
    }
    String damageHint(){
        switch(lastDamage){
            case DAMAGE_PULSE:return "红圈收拢前，先拖出圈外。";
            case DAMAGE_CONTACT:return "与病毒拉开距离，不要贴着敌群横移。";
            case DAMAGE_GATE:return "闸线不会追人。横移出红带，或连续命中菱标敌人打断蓄力。";
            case DAMAGE_BOSS:return "看到首领的蓄力标记，先让开危险路线。";
            case DAMAGE_EXPLOSIVE:return "爆裂体开始蓄力时先出圈，也可以提前击破，爆风会伤到旁边的敌人。";
            default:return "";
        }
    }
    int settleReward(boolean win){long result=mode==VirusBalance.ENDLESS?endlessGold+(long)coins:VirusBalance.reward(level,win,coins,mode);return (int)Math.min(Integer.MAX_VALUE,result);}
    void explode(float x,float y,int color,int count){
        for(int i=0;i<count&&bursts.size()<MAX_PARTICLES;i++){
            double a=effects.nextDouble()*Math.PI*2;float speed=45+effects.nextFloat()*230;
            bursts.add(new Burst(x,y,(float)Math.cos(a)*speed,(float)Math.sin(a)*speed, .22f+effects.nextFloat()*.46f,1.5f+effects.nextFloat()*4.5f,color));
        }
    }
    static boolean overlap(float x,float y,float r,float xx,float yy,float rr){
        float dx=x-xx,dy=y-yy,sum=r+rr;return dx*dx+dy*dy<sum*sum;
    }
    private void stageChallengeTick(float dt){
        if(mode!=VirusBalance.NORMAL||stageChallenge.kind==VirusStageChallenge.NONE)return;
        if(stageChallenge.phase==VirusStageChallenge.PHASE_IDLE&&relay.age<1.25f)return;
        // Telegraph during the last regular packs. A fast replay can destroy the boss
        // before its entire sprite enters, so visibility isn't a reliable start signal.
        boolean bossApproaching=stageChallenge.bossStage
                &&(bossAnnounced||total-spawned<=VirusBalance.batch(level,mode)*2+1);
        int event=stageChallenge.step(dt,wave(),bossApproaching,shipX,shipY,kills,damageSerial);
        if(event!=VirusStageChallenge.EVENT_WON)return;
        if(stageChallenge.kind==VirusStageChallenge.CATCH){
            invulnerable=Math.max(invulnerable,1.5f);
            effect(FX_SHIELD,shipX,shipY,109,.62f,0xFF72F5CB);
        }else if(stageChallenge.kind==VirusStageChallenge.HOLD){
            boost=Math.max(boost,3f);
            effect(FX_FIRE,shipX,shipY-14,101,.55f,0xFFFFB357);
        }else if(stageChallenge.bossStage&&spawned<total){
            stageChallenge.pendingBossReward=true;
        }else applyTactic(stageChallenge.choice);
    }
    private void applyTactic(int choice){
        if(choice==VirusStageChallenge.CHOICE_ATTACK){
            rateBoost=Math.max(rateBoost,3.5f);
            effect(FX_WING,shipX,shipY,115,.57f,0xFFB9A3FF);
        }else if(choice==VirusStageChallenge.CHOICE_DEFENSE){
            invulnerable=Math.max(invulnerable,2.2f);
            effect(FX_SHIELD,shipX,shipY,116,.68f,0xFF72F5CB);
        }
    }
    private void cleanPulseCounter(){
        int damage=scaled(mainShotDamage())*2;
        for(int i=-1;i<=1;i++)shoot(shipX+i*7,shipY-13,i*105,-465,damage,FROST);
        counterGlow=1.05f;counterSerial++;
        effect(FX_RING,shipX,shipY,98,.43f,0xFF8EEAFF);
    }
    void followAim(float dt){
        float follow=Math.min(1,dt*25);
        shipX+=(targetX-shipX)*follow;shipY+=(targetY-shipY)*follow;
    }
    void step(float dt){
        if(state!=RUNNING)return;
        dt=clamp(dt,0,.034f);time+=dt;counterGlow=Math.max(0,counterGlow-dt);
        comboClock-=dt;if(comboClock<=0)combo=0;
        // Preparation is safe: don't spend the user's boost, shield, or fire-rate timer here.
        if(mode!=VirusBalance.NORMAL||spawned>0){
            boost=Math.max(0,boost-dt);rateBoost=Math.max(0,rateBoost-dt);invulnerable=Math.max(0,invulnerable-dt);
        }
        shake=Math.max(0,shake-dt);screenFlash=Math.max(0,screenFlash-dt);
        followAim(dt);
        if(!rebuilt||!isTacticalWave()&&planWave>0&&!viruses.isEmpty()&&level>=8&&!VirusGateFormation.winding(this))pulseTick(dt);
        spawnClock-=dt;bossAlert=Math.max(0,bossAlert-dt);
        if(rebuilt){
            plannedSpawns(dt);
            roles.tick(this,dt);
            if(state!=RUNNING)return;
            loadout.tick(dt);
        }else if(spawned<total&&spawnClock<=0){spawnBatch();}
        if(!isTacticalWave())relay.step(this,dt);
        shotClock-=dt;
        if(shotClock<=0){fire();shotClock+=1/(1.25f*shotCadence()*(1+gearRate/100f)*(rateBoost>0?2:1));}
        sideClock-=dt;
        if(side!=NONE&&sideClock<=0){
            int before=weaponSerial[side];
            fireSide();
            sideClock=side==BLADE&&weaponSerial[side]==before?BLADE_READY_RECHECK
                    :automaticCooldown(side,false)*(1-gearCooldown/100f);
        }
        side2Clock-=dt;
        if(side2!=NONE&&side2Clock<=0){
            int before=weaponSerial[side2];
            fireWeapon(side2,side2Level);
            side2Clock=side2==BLADE&&weaponSerial[side2]==before?BLADE_READY_RECHECK
                    :automaticCooldown(side2,true)*(1-gearCooldown/100f);
        }
        synergy(dt);
        int original=viruses.size();for(int i=0;i<original;i++){Virus v=viruses.get(i);v.skillClock-=dt;
            if(!rebuilt&&v.type==HEALER&&v.skillClock<=0){v.skillClock=3;for(Virus o:viruses)if(o!=v&&Math.hypot(o.x-v.x,o.y-v.y)<100)o.hp=Math.min(o.maxHp,o.hp+Math.max(1,o.maxHp/15));}
            if(v.type==SUMMONER&&v.skillClock<=0&&v.casts<5&&viruses.size()<68){v.skillClock=5;v.casts++;minion(v,1,VirusBalance.hp(level)/2);}
            if(v.type==BOSS&&v.y+v.r>44&&v.y-v.r<H)bossTick(v,dt);
            if(v.course!=0&&v.y+v.r>=44&&v.courseTime<2.1f){
                v.courseTime+=dt;
                if(Math.abs(v.vx)<114f){
                    float bend=v.courseTime<.68f?21f:-91f;
                    v.vx+=v.course*bend*dt*(v.slowed()?.45f:1f);
                }
            }
            v.slow=Math.max(0,v.slow-dt);v.reserveIce=Math.max(0,v.reserveIce-dt);float speed=v.slowed()?.48f:1;if(rebuilt&&v.tactics.charge>0)speed*=.18f;float mag=(float)Math.hypot(v.vx,v.vy);if(mag>250){v.vx*=250/mag;v.vy*=250/mag;}
            v.x+=v.vx*dt*speed;v.y+=v.vy*dt*speed*(rebuilt?roles.movementScale(v):1f);v.flash=Math.max(0,v.flash-dt);
            if(v.x<v.r){v.x=v.r;v.vx=Math.abs(v.vx);}
            if(v.x>W-v.r){v.x=W-v.r;v.vx=-Math.abs(v.vx);}
            if(v.y<44-v.r-70&&v.vy<0){v.y=44-v.r-70;v.vy=Math.abs(v.vy);}
            if(v.vy<25)v.vy=Math.min(25,v.vy+dt*110);
            if(v.y-v.r>H){
                v.passes++;v.reserveIce=0;recycleCount++;v.y=44-v.r-10;v.vy=Math.max(65,Math.abs(v.vy));
                if(mode==VirusBalance.NORMAL&&(rebuilt?planCursor>=plan.waves.get(planWave).spawns.size():spawned>=total)&&viruses.size()<=2&&v.passes>=2&&v.type!=BOSS){
                    // Give a lingering straggler a readable second approach, not an automatic kill.
                    v.x=clamp(shipX,v.r+12,W-v.r-12);v.vx=0;
                }
                effect(FX_ENTRY,v.x,49,v.r*3.0f,.32f,v.color);
            }
        }
        for(int i=0;i<viruses.size();i++)for(int j=i+1;j<viruses.size();j++){
            Virus a=viruses.get(i),b=viruses.get(j);
            if(a.y+a.r<44||b.y+b.r<44)continue;
            float dx=b.x-a.x,dy=b.y-a.y,sum=a.r+b.r;
            if(Math.abs(dx)>=sum||Math.abs(dy)>=sum)continue;
            float ds=dx*dx+dy*dy;
            if(ds>=sum*sum)continue;
            float d=(float)Math.sqrt(ds),nx=d<.001f?1:dx/d,ny=d<.001f?0:dy/d;
            float push=(sum-d)*.34f;
            a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;
            float approach=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
            if(approach>0){a.vx-=approach*nx*.65f;a.vy-=approach*ny*.40f;b.vx+=approach*nx*.65f;b.vy+=approach*ny*.40f;}
        }
        for(int i=shots.size()-1;i>=0;i--){
            Shot s=shots.get(i);
            if(s.kind==MISSILE&&!viruses.isEmpty()){
                Virus near=null;float dist=Float.MAX_VALUE;
                for(Virus v:viruses){
                    if(v.y>s.y+20)continue;
                    float dx=v.x-s.x,dy=v.y-s.y,dd=dx*dx+dy*dy;
                    if(dd<dist){dist=dd;near=v;}
                }
                if(near!=null&&dist>1){
                    float len=(float)Math.sqrt(dist),f=Math.min(1,dt*6);
                    s.vx+=(300*(near.x-s.x)/len-s.vx)*f;
                    s.vy+=(300*(near.y-s.y)/len-s.vy)*f;
                }
            }
            s.x+=s.vx*dt;s.y+=s.vy*dt;
            if(!s.charged&&!isTacticalWave())relay.shot(this,s);
            if(s.y<30||s.y>H+10||s.x<0||s.x>W){shots.remove(i);continue;}
            for(int j=viruses.size()-1;j>=0;j--){
                Virus v=viruses.get(j);
                if(v.y+v.r<44||Math.abs(s.x-v.x)>s.r+v.r||Math.abs(s.y-v.y)>s.r+v.r)continue;
                if(overlap(s.x,s.y,s.r,v.x,v.y,v.r)){
                    if(s.kind==MISSILE||s.kind==FISSION)effect(s.kind==MISSILE?FX_MISSILE_POP:FX_FISSION_POP,s.x,s.y,54,.31f,0xFFFFA45F);
                    if(s.kind==FISSION){float x=v.x,y=v.y;for(Virus o:viruses)if(o!=v&&Math.hypot(o.x-x,o.y-y)<65)o.slow=1.5f;}
                    hit(j,s.damage);shots.remove(i);break;
                }
            }
        }
        // Resolve after all attack iterators finish; only explosive units trigger another pulse.
        if(rebuilt){
            roles.resolveDeaths(this,dt);
            // Resolve after the final projectile/chain on this frame; a destroyed or
            // disrupted transmitter cannot produce a phantom strike.
            for(Virus v:viruses)if(v.gate.pattern!=0||v.type==BOSS){
                v.gate.tick(this,v,dt);
                if(state!=RUNNING)return;
            }
        }
        else for(int d=0;d<detonations.size();d++){
            Virus origin=detonations.get(d);
            effect(FX_RING,origin.x,origin.y,205,.42f,origin.color);
            for(int j=viruses.size()-1;j>=0;j--){
                Virus target=viruses.get(j);
                if(target.y+target.r>=44&&Math.hypot(target.x-origin.x,target.y-origin.y)<95)hit(j,origin.maxHp);
            }
        }
        detonations.clear();
        for(int i=bursts.size()-1;i>=0;i--){
            Burst b=bursts.get(i);b.life-=dt;if(b.life<=0){bursts.remove(i);continue;}
            b.x+=b.vx*dt;b.y+=b.vy*dt;
        }
        for(int i=fx.size()-1;i>=0;i--){Fx f=fx.get(i);f.life-=dt;if(f.life<=0)fx.remove(i);}
        for(int i=numbers.size()-1;i>=0;i--){FloatText n=numbers.get(i);n.life-=dt;n.y-=32*dt;if(n.life<=0)numbers.remove(i);}
        for(int i=hazards.size()-1;i>=0;i--){Hazard h=hazards.get(i);h.life-=dt;h.delay-=dt;
            if(h.life<=0){
                if(h.counterPulse&&!h.counterTouched&&invulnerable<=0&&damageSerial==h.damageAtPlacement
                        &&!overlap(shipX,shipY,SHIP_R,h.x,h.y,h.r))cleanPulseCounter();
                hazards.remove(i);continue;
            }
            if(h.delay>0)continue;
            if(h.counterPulse&&(invulnerable>0||overlap(shipX,shipY,SHIP_R,h.x,h.y,h.r)))h.counterTouched=true;
            if(h.pulse&&h.delay+dt>0){effect(FX_RING,h.x,h.y,h.r*2.8f,.23f,h.color);explode(h.x,h.y,h.color,12);}
            h.x+=h.vx*dt;h.y+=h.vy*dt;h.r+=h.grow*dt;
            if(h.x<-120||h.x>W+120||h.y<-120||h.y>H+120){hazards.remove(i);continue;}
            if(invulnerable<=0&&overlap(shipX,shipY,SHIP_R,h.x,h.y,h.r)){hazards.remove(i);if(takeHit(h.pulse?DAMAGE_PULSE:DAMAGE_BOSS))return;}
        }
        for(Virus v:viruses)if(invulnerable<=0&&overlap(shipX,shipY,SHIP_R,v.x,v.y,v.r*.83f)){if(takeHit(DAMAGE_CONTACT))return;v.vy=-Math.abs(v.vy)-40;break;}
        if(rebuilt)salvage.step(this,dt);
        if(!rebuilt)stageChallengeTick(dt);
        if(spawned==total&&viruses.isEmpty()&&(!rebuilt||!roles.hasPendingBlasts())){if(mode==VirusBalance.ENDLESS){endlessCleared++;relay.next();endlessGold=Math.min(Integer.MAX_VALUE,endlessGold+VirusBalance.gold(level));if(level<Integer.MAX_VALUE-1)level++;pulseClock=3.3f;bossAnnounced=false;bossAlert=0;volley=0;spawnClock=.4f;spawned=0;total=VirusBalance.count(level);hazards.clear();shields=Math.min(Math.max(2,maxShields),shields+1);skillCharges=Math.min(maxSkills,skillCharges+1);if(rebuilt){refillFieldSupply(true);primePlan(true);}}else state=WON;}
    }
}
