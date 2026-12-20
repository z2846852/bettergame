package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

/** Fair comparison at the same starter rig. Drives only normal steering and a starter tool. */
public final class VirusTacticalOpeningPlayTest {
    private static final int IDLE=0, SWEEP=1, INTENT=2, JAM=3;
    private static final float DT=1f/60f;

    private static final class Result {
        float firstWave=60f, elapsed=60f;
        int state, hits, pursuit, flank, bait, shells, jams, refills;
        long damage;
        @Override public String toString(){
            return String.format(java.util.Locale.ROOT,
                    "state=%d first=%.2fs total=%.2fs hits=%d pursuit=%d flank=%d bait=%d shells=%d jam=%d directional=%d",
                    state,firstWave,elapsed,hits,pursuit,flank,bait,shells,jams,damage);
        }
    }

    private static boolean visible(VirusModel.Virus v){return v.hp>0&&v.y+v.r*.45f>=50&&v.y<=596;}
    private static VirusModel.Virus matching(VirusModel m,int role){
        VirusModel.Virus result=null;
        for(VirusModel.Virus v:m.viruses)if(visible(v)&&(role<0||v.type==role)&&(result==null||v.y>result.y))result=v;
        return result;
    }
    private static float coarse(float p){return Math.round(p/8f)*8f;}
    private static void point(VirusModel m,float x,float y){m.aim(coarse(x),coarse(y));}

    private static Result trial(int stage,int policy){
        VirusModel m=new VirusModel();m.rebuilt=true;
        m.start(stage,1,1,VirusModel.NONE,1);
        m.configure(VirusBalance.NORMAL,VirusModel.NONE,1,0,false);
        m.loadout.begin(VirusRebuildEquipment.RAIL);
        Result r=new Result();
        int escape=0;
        float lastRefill=0;
        float escapeX=0,escapeY=0;
        for(int tick=0;tick<3600&&m.state==VirusModel.RUNNING;tick++){
            float t=tick*DT;
            if(escape>0){point(m,escapeX,escapeY);escape--;}
            else if(policy==SWEEP){
                float p=t/1.45f;
                float u=p-(int)p;
                if(((int)p&1)!=0)u=1-u;
                point(m,38+u*284,535);
            }else if(policy!=IDLE&&tick%5==0){
                int role=stage==1?VirusModel.HEALER:stage==2?VirusModel.SHIELD:VirusModel.EXPLOSIVE;
                VirusModel.Virus v=matching(m,role);
                if(v!=null&&stage==1){
                    point(m,v.x+v.vx*.12f,v.y+98f);
                }else if(v!=null&&stage==2&&policy==JAM){
                    point(m,v.x+v.vx*.10f,v.y+115f);
                    if(m.roles.guardKind(v)==VirusRoleCombat.GUARD_CASTER&&m.loadout.use(m,VirusRebuildEquipment.JAMMER))r.jams++;
                }else if(v!=null&&stage==2&&v.tactics.armorOpen<=0f&&v.tactics.jam<=0f&&
                        m.roles.guardKind(v)==VirusRoleCombat.GUARD_CASTER){
                    point(m,v.x+(v.x<180?98:-98),v.y+142f);
                }else if(v!=null&&stage==2){
                    point(m,v.x+v.vx*.10f,v.y+98f);
                }else if(v!=null&&stage==3&&v.tactics.charge>0.01f&&v.tactics.baitAimed){
                    escape=65;
                    escapeX=v.tactics.blastX+(v.tactics.blastX<180?108:-108);
                    escapeY=v.tactics.blastY+118;
                    point(m,escapeX,escapeY);
                }else if(v!=null&&stage==3&&m.roles.baitReady(v)){
                    float center=0;
                    int bodies=0;
                    for(VirusModel.Virus enemy:m.viruses)if(enemy.type==VirusModel.HEAVY&&visible(enemy)){
                        center+=enemy.x;bodies++;
                    }
                    point(m,bodies>0?center/bodies:v.x,v.y+116f);
                }else{
                    v=matching(m,-1);
                    if(v!=null)point(m,v.x+v.vx*.15f,Math.max(345f,v.y+121f));
                    else point(m,180,535);
                }
            }
            m.step(DT);
            if(m.fieldSupplyUntil>lastRefill){r.refills++;lastRefill=m.fieldSupplyUntil;}
            if(m.wave()>1&&r.firstWave==60f)r.firstWave=m.time;
        }
        r.elapsed=m.time;r.state=m.state;r.hits=m.damageSerial;
        r.pursuit=m.roles.pursuitBreaches;r.flank=m.roles.flankBreaches;
        r.bait=m.roles.baitMarks;r.shells=m.roles.shellsBroken;r.damage=m.roles.directionalDamage;
        return r;
    }

    @Test public void winningInputsDifferAtIdenticalStarterGear(){
        for(int stage=1;stage<=3;stage++){
            Result intentional=trial(stage,INTENT), sweep=trial(stage,SWEEP), idle=trial(stage,IDLE);
            System.out.printf("starter L%d deliberate %s%n          sweep      %s%n          idle       %s%n",stage,intentional,sweep,idle);
            assertEquals("intentional loses on L"+stage+": "+intentional,VirusModel.WON,intentional.state);
            assertTrue("generic sweep skipped lesson L"+stage+": "+sweep+" vs "+intentional,
                    sweep.state!=VirusModel.WON||sweep.firstWave>=intentional.firstWave+3f);
            assertTrue("idle skipped lesson L"+stage+": "+idle+" vs "+intentional,
                    idle.state!=VirusModel.WON||idle.firstWave>=intentional.firstWave+3f);
            if(stage==1){assertTrue(intentional.pursuit>0);assertEquals(0,sweep.pursuit);}
            if(stage==2){assertTrue(intentional.flank>0);assertEquals(0,sweep.flank);}
            if(stage==3){assertTrue(intentional.bait>0&&intentional.shells>0&&intentional.damage>0);assertEquals(0,sweep.shells);}
        }
    }

    @Test public void bottomJammerDoesNotReplaceApproachAgainstRearCover(){
        VirusModel m=new VirusModel();m.rebuilt=true;
        m.start(1,1,1,VirusModel.NONE,1);
        m.configure(VirusBalance.NORMAL,VirusModel.NONE,1,0,false);
        m.loadout.begin(VirusRebuildEquipment.RAIL);
        VirusModel.Virus healer=null;
        for(int tick=0;tick<600&&healer==null;tick++){
            m.step(DT);
            healer=matching(m,VirusModel.HEALER);
            if(healer!=null&&!m.loadout.canUse(m,VirusRebuildEquipment.JAMMER))healer=null;
        }
        assertNotNull(healer);
        assertEquals(535f,m.shipY,.001f);
        assertEquals(VirusRoleCombat.GUARD_REAR,m.roles.guardKind(healer));
        assertTrue(m.loadout.use(m,VirusRebuildEquipment.JAMMER));
        assertTrue(healer.tactics.jam>0);
        assertTrue(m.roles.blocksHit(m,healer));
        assertEquals(0,m.roles.pursuitBreaches);
    }

    @Test public void starterJammerIsARealShieldAlternativeWithoutNewEquipment(){
        Result jam=trial(2,JAM);
        System.out.println("starter L2 optional free disrupt: "+jam);
        assertEquals(VirusModel.WON,jam.state);
        assertEquals(2,jam.jams);
        assertTrue(jam.refills>0);
        assertTrue("interrupt should be earlier than fallback",jam.firstWave<12f);
    }
}
