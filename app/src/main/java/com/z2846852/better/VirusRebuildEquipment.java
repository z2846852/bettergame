package com.z2846852.better;

import java.util.ArrayList;
import java.util.Comparator;

/** The manual slot explicitly trades damage, disruption and control. No timers run outside battle. */
final class VirusRebuildEquipment {
    static final int RAIL=0, ARC=1, CRYO=2;
    static final String[] RESERVE_NAMES={"贯穿光矛","断链电弧","冷凝冲击"};
    static final String[] RESERVE_TIPS={
            "对齐一列贯穿，重甲吃额外伤害。连穿两只后，横移到另一列再按一次，免费追射。",
            "优先打断敌方支援或爆炸体。打断后再按一次，电流从它的位置跳向最多三个邻敌。",
            "给近处敌群挂冰减速 3.2 秒。冻住两只时可再按一次碎冰增伤，代价是提前解冻。"
    };
    static final String[] RESERVE_AIM_HINTS={
            "横移到目标这一列，让机头对准敌人。", "靠近敌人，进入电弧射程。", "靠近敌群，进入冷凝冲击射程。"
    };
    static final int REPAIR=0, JAMMER=1, PHASE=2;
    static final String[] ITEM_NAMES={"修复","干扰","相位"};
    static final String[] ITEM_TIPS={
            "恢复一格已损护盾，满盾不消耗", "打断闸阵，或让支援和爆炸敌人停机 3.5 秒", "1.45 秒免伤，穿过封路"
    };

    /** Shared decision used by both the gameplay command and the HUD. */
    enum ActionState {
        READY("可用","现在可以使用。"),
        PREPARING("准备","首批敌人还没出场。"),
        BATTLE_ENDED("已结束","本场战斗已经结束。"),
        DEPLETED("用完","本次携带的次数已用完。"),
        REPAIR_FULL("满盾","护盾没有损坏，修复不会消耗。"),
        NO_TARGET("无目标","当前没有合适的目标。"),
        FIELD_RECOVERY("缓冲","刚用了一个道具，稍等再用。"),
        ALREADY_PHASED("免伤中","已在免伤状态，不会重复消耗相位。"),
        FOLLOW_ARMING("已蓄能","技巧追击已装填。"),
        CHANGE_LANE("换一列","横移到另一列，瞄准新的目标再按。"),
        AIM_NEW("对准新敌","对准未被刚才那一矛击中的敌人。"),
        WAIT_CHAIN("等邻敌","等敌人进入刚被打断的目标附近，再点按跳链。"),
        COOLDOWN("冷却","主动副武器正在冷却。");

        final String label, explanation;

        ActionState(String label,String explanation) {
            this.label=label;
            this.explanation=explanation;
        }
    }

    private static final float[] COOLDOWN={8.25f,10f,12f};
    private static final int[] STOCK={1,1,2};
    private static final float RAIL_LENGTH=435f, RAIL_HALF_WIDTH=21f, ARC_RANGE=330f, CRYO_RANGE=250f;
    private static final float CRYO_RADIUS=108f, ARC_JAM=2.6f, JAM_PULSE=3.5f, PHASE_TIME=1.45f;
    private static final float FIELD_LOCK=.5f, READY_EPSILON=.001f;
    private static final int CYAN=0xFF64ECFF, GOLD=0xFFFFDA79, FROST_BLUE=0xFF90E0FF, GREEN=0xFF77FFD0;

    static int normalizeReserve(int id) { return id>=0&&id<RESERVE_NAMES.length?id:RAIL; }

    static final class Run {
        private final int[] left=STOCK.clone();
        private final int[] maxPack=STOCK.clone();
        private int reserveId=RAIL;
        private float reserveLeft, fieldLock;
        private final VirusReserveTechnique follow=new VirusReserveTechnique();

        void begin(int selected) { begin(selected,0); }

        /** The defensive equipment set earns extra consumables, never a repeatable damage buff. */
        void begin(int selected,int gearBonus) {
            reserveId=normalizeReserve(selected);
            reserveLeft=fieldLock=0;follow.reset();
            System.arraycopy(STOCK,0,maxPack,0,maxPack.length);
            if (gearBonus>0) maxPack[REPAIR]++;
            if (gearBonus>1) maxPack[JAMMER]++;
            System.arraycopy(maxPack,0,left,0,left.length);
        }

        void tick(float dt) {
            if (!(dt>0f)||!Float.isFinite(dt)) return;
            reserveLeft=Math.max(0,reserveLeft-dt);
            follow.tick(dt);
            fieldLock=Math.max(0,fieldLock-dt);
        }

        boolean hasFollow(VirusModel m) { return follow.active(m); }
        String actionName(VirusModel m) { return hasFollow(m)?follow.name():RESERVE_NAMES[reserveId]; }
        float actionSeconds(VirusModel m) { return hasFollow(m)?follow.seconds():reserveLeft; }
        int reserveId() { return reserveId; }
        float reserveRemaining() { return reserveLeft; }
        float reserveCooldown() { return COOLDOWN[reserveId]; }
        int remaining(int kind) { return kind>=0&&kind<left.length?left[kind]:0; }
        int capacity(int kind) { return kind>=0&&kind<maxPack.length?maxPack[kind]:0; }

        /** One clean-wave refund, also usable once at an endless-stage transition. */
        void onWaveCleared(boolean clean) {
            if (!clean) return;
            for (int kind:new int[]{JAMMER,PHASE,REPAIR}) {
                if (left[kind]<maxPack[kind]) { left[kind]++; return; }
            }
            reserveLeft=Math.max(0,reserveLeft-2f);
        }

        ActionState itemState(VirusModel m,int kind) {
            ActionState battle=battleState(m);
            if (battle!=ActionState.READY) return battle;
            if (remaining(kind)<=0) return ActionState.DEPLETED;
            if (kind==REPAIR&&m.shields>=m.maxShields) return ActionState.REPAIR_FULL;
            if (kind==PHASE&&m.invulnerable>=.7f) return ActionState.ALREADY_PHASED;
            if (kind==JAMMER&&!hasJamTarget(m)) return ActionState.NO_TARGET;
            return fieldLock>READY_EPSILON?ActionState.FIELD_RECOVERY:ActionState.READY;
        }

        boolean canUse(VirusModel m,int kind) {
            return itemState(m,kind)==ActionState.READY;
        }

        boolean use(VirusModel m,int kind) {
            if (!canUse(m,kind)) return false;
            left[kind]--;
            fieldLock=FIELD_LOCK;
            // Reuse the defensive activation cue for repairs and phase, not the damage-boost cue.
            m.lastSkillKind=kind==JAMMER?1:2;
            m.skillSerial++;
            if (kind==REPAIR) {
                m.shields++;
                m.effect(VirusModel.FX_SHIELD,m.shipX,m.shipY,106f,.52f,GREEN);
            } else if (kind==PHASE) {
                m.invulnerable=Math.max(m.invulnerable,PHASE_TIME);
                m.effect(VirusModel.FX_SHIELD,m.shipX,m.shipY,122f,.58f,CYAN);
            } else {
                m.effect(VirusModel.FX_RING,m.shipX,m.shipY,225f,.60f,GOLD);
                for (VirusModel.Virus v:m.viruses) {
                    if (!canJam(v)) continue;
                    VirusRoleCombat.jam(v,JAM_PULSE);
                    m.effect(VirusModel.FX_RING,v.x,v.y,Math.max(44f,v.r*3f),.53f,GOLD);
                }
            }
            return true;
        }

        ActionState reserveState(VirusModel m) {
            ActionState battle=battleState(m);
            if (battle!=ActionState.READY) return battle;
            if (follow.active(m)) return follow.state(m);
            if (reserveLeft>READY_EPSILON) return ActionState.COOLDOWN;
            if (reserveId==RAIL) {
                for (VirusModel.Virus v:m.viruses) if (inRail(m,v)) return ActionState.READY;
                return ActionState.NO_TARGET;
            }
            return target(m,reserveId)==null?ActionState.NO_TARGET:ActionState.READY;
        }

        boolean canFireReserve(VirusModel m) {
            return reserveState(m)==ActionState.READY;
        }

        boolean fireReserve(VirusModel m) {
            if (!canFireReserve(m)) return false;
            int damage=reserveDamage(m.mainShotDamage(),m.coreBonus,reserveId,m.boost>0f);
            if (follow.active(m)) {
                int hits=follow.fire(m,damage);
                if (hits>=3) reserveLeft=Math.max(0,reserveLeft-2f);
                return true;
            }
            follow.reset();reserveLeft=COOLDOWN[reserveId];
            if (reserveId==RAIL) {
                m.weaponSerial[VirusModel.LASER]++;
                m.effect(VirusModel.FX_SIDE+VirusModel.LASER-1,m.shipX,m.shipY,m.shipX,
                        Math.max(44f,m.shipY-RAIL_LENGTH),RAIL_HALF_WIDTH,.50f,CYAN);
                ArrayList<VirusModel.Virus> line=new ArrayList<>();
                for (VirusModel.Virus v:m.viruses) if (inRail(m,v)) line.add(v);
                line.sort(Comparator.comparingDouble(v->-v.y));
                for (int i=0;i<Math.min(4,line.size());i++) {
                    VirusModel.Virus v=line.get(i);
                    if(applyDamage(m,v,v.type==VirusModel.HEAVY?damage+damage/2:damage)) follow.tag(v);
                }
                follow.prime(m,RAIL,null);
            } else {
                VirusModel.Virus anchor=target(m,reserveId);
                if (reserveId==ARC) {
                    m.weaponSerial[VirusModel.CHAIN]++;
                    boolean interrupted=canJam(anchor);
                    VirusRoleCombat.jam(anchor,ARC_JAM);
                    m.effect(VirusModel.FX_SIDE+VirusModel.CHAIN-1,m.shipX,m.shipY,anchor.x,anchor.y,16f,.45f,GOLD);
                    applyDamage(m,anchor,damage);
                    if(interrupted) follow.prime(m,ARC,anchor);
                } else {
                    m.weaponSerial[VirusModel.FROST]++;
                    m.effect(VirusModel.FX_SIDE+VirusModel.FROST-1,anchor.x,anchor.y,CRYO_RADIUS*2,.68f,FROST_BLUE);
                    ArrayList<VirusModel.Virus> cluster=new ArrayList<>();
                    for (VirusModel.Virus v:m.viruses) if (onScreen(v)&&distance2(v,anchor.x,anchor.y)<=CRYO_RADIUS*CRYO_RADIUS) cluster.add(v);
                    cluster.sort(Comparator.comparingDouble(v->distance2(v,anchor.x,anchor.y)));
                    for (int i=0;i<Math.min(6,cluster.size());i++) {
                        VirusModel.Virus v=cluster.get(i);
                        v.reserveIce=Math.max(v.reserveIce,3.2f);
                        applyDamage(m,v,damage);
                        if(onScreen(v)&&m.viruses.contains(v)) follow.tag(v);
                    }
                    follow.prime(m,CRYO,null);
                }
            }
            return true;
        }
    }

    static boolean applyDamage(VirusModel m,VirusModel.Virus v,int damage) {
        // Killing split/escort enemies can alter the roster; only use an index resolved at attack time.
        int i=m.viruses.indexOf(v);
        int before=m.hitSerial;
        if (i>=0) m.hit(i,damage);
        return before!=m.hitSerial;
    }

    private static ActionState battleState(VirusModel m) {
        if (m.state==VirusModel.READY) return ActionState.PREPARING;
        if (m.state!=VirusModel.RUNNING) return ActionState.BATTLE_ENDED;
        return m.spawned==0&&m.viruses.isEmpty()?ActionState.PREPARING:ActionState.READY;
    }

    private static boolean hasJamTarget(VirusModel m) {
        for (VirusModel.Virus v:m.viruses) if (canJam(v)) return true;
        return false;
    }

    private static boolean canJam(VirusModel.Virus v) {
        // The original controls could burn a charge on spent bombs or expired healers.
        // Leave an already-disabled foe alone until a refresh would materially help.
        if (!onScreen(v)||v.y<44f+v.r||v.y>VirusModel.H-4f||v.tactics.jam>=.55f) return false;
        return v.gate.state==VirusGateFormation.WINDUP || v.type==VirusModel.SHIELD
                ||v.type==VirusModel.HEALER&&v.tactics.healCharges>0
                ||v.type==VirusModel.EXPLOSIVE&&!v.tactics.spent;
    }

    static boolean onScreen(VirusModel.Virus v) {
        return v.hp>0&&v.y+v.r>=44f&&v.y-v.r<VirusModel.H;
    }

    static boolean inRail(VirusModel m,VirusModel.Virus v) {
        return onScreen(v)&&v.y<m.shipY&&v.y+v.r>=Math.max(44f,m.shipY-RAIL_LENGTH)
                &&Math.abs(v.x-m.shipX)<v.r+RAIL_HALF_WIDTH;
    }

    static float distance2(VirusModel.Virus v,float x,float y) {
        float dx=v.x-x,dy=v.y-y;
        return dx*dx+dy*dy;
    }

    private static VirusModel.Virus target(VirusModel m,int id) {
        float range=id==ARC?ARC_RANGE:CRYO_RANGE;
        int bestTier=-1;
        float bestDist=Float.MAX_VALUE;
        VirusModel.Virus best=null;
        for (VirusModel.Virus v:m.viruses) {
            if (!onScreen(v)) continue;
            float d=distance2(v,m.shipX,m.shipY);
            if (d>range*range) continue;
            int tier=id==ARC?(v.type==VirusModel.SHIELD?3:v.type==VirusModel.HEALER?2:v.type==VirusModel.EXPLOSIVE?1:0):0;
            if(id==ARC&&canJam(v))tier+=4;
            if (tier>bestTier||(tier==bestTier&&d<bestDist)) { bestTier=tier;bestDist=d;best=v; }
        }
        return best;
    }

    private static int reserveDamage(int base,int bonus,int id,boolean boosted) {
        int multiplier=id==RAIL?11:id==ARC?8:5;
        return (int)Math.max(1,Math.round(base*multiplier*(1+bonus/100.0)*(boosted?2:1)));
    }

    static final String POWER_EXPLANATION="以标准靶的常态输出和满载护盾评估；不计临时增益、控制或实战命中率。";

    /** Stable comparison index, not a claim about actual damage or stage difficulty. */
    static long power(VirusModel m) {
        return power(m,m.loadout.reserveId());
    }

    static long power(VirusModel m,int selected) {
        // Benchmark: one narrow standard target, no field items or boost. Use issued weapon
        // coefficients against it (e.g. one laser hit is 3x, one cryo hit is 1x); don't count
        // every spread pellet as hitting the same enemy. Shields add 12 rating per permanent cell.
        double bonus=1+m.coreBonus/100.0;
        double fire=m.mainShotDamage()*bonus*1.25*m.shotCadence()*(1+m.gearRate/100.0);
        fire+=passive(m,m.side,m.sideLevel,bonus,m.gearCooldown,false);
        fire+=passive(m,m.side2,m.side2Level,bonus,m.gearCooldown,true);
        int id=normalizeReserve(selected);
        fire+=reserveDamage(m.mainShotDamage(),m.coreBonus,id,false)/COOLDOWN[id];
        return Math.max(1L,Math.round(fire*(1+m.gearCrit/100.0)+12*Math.max(0,m.maxShields)));
    }

    private static double passive(VirusModel m,int side,int level,double bonus,int reduction,boolean secondSlot) {
        if (side<=VirusModel.NONE||side>VirusModel.BLADE) return 0;
        double hit=side==VirusModel.LASER?3:side==VirusModel.MISSILE||side==VirusModel.CHAIN||side==VirusModel.TURRET?2:1;
        double cadence=m.automaticCooldown(side,secondSlot);
        return m.automaticDamage(level)*bonus*hit/(cadence*(1-Math.min(55,Math.max(0,reduction))/100.0));
    }

    private VirusRebuildEquipment() {}
}
