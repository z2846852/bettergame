package com.z2846852.better;

import org.junit.Test;

import static org.junit.Assert.*;

public final class VirusRebuildIntegrationTest {
    private VirusModel start(int level,int mode){
        VirusModel model=new VirusModel(); model.rebuilt=true;
        model.start(level,1,1,0,1);
        model.configure(mode,0,1,0,false);
        model.loadout.begin(0);
        return model;
    }
    private void quiet(VirusModel model,float seconds){
        model.shotClock=Float.MAX_VALUE;
        model.invulnerable=Float.MAX_VALUE;
        int ticks=Math.round(seconds*60);
        for(int i=0;i<ticks;i++)model.step(1f/60f);
    }
    @Test public void keepsFullBudgetWhenPlannedTargetsEnter(){
        VirusModel m=start(1,0);
        long total=m.stageHp();
        assertEquals(total,m.remainingHp());
        quiet(m,2.7f);
        assertTrue(m.spawned>0);
        assertEquals(total,m.remainingHp());
        VirusModel.Virus v=m.viruses.get(0);
        assertTrue(v.hp>1);
        m.hit(0,1);
        assertEquals(total-m.healthUnit,m.remainingHp());
    }
    @Test public void nextWaveStartsOnlyAfterWaveClearWithBreathingRoom(){
        VirusModel m=start(1,0);
        quiet(m,6);
        assertEquals(1,m.wave());
        assertEquals(m.plan.waves.get(0).spawns.size(),m.planCursor);
        for(int i=m.viruses.size()-1;i>=0;i--)m.hit(i,1_000_000);
        int spawned=m.spawned;
        quiet(m,.55f);
        assertEquals(2,m.wave());
        assertEquals(spawned,m.spawned);
        quiet(m,1.8f);
        assertTrue(m.spawned>spawned);
        assertTrue(m.remainingHp()<m.stageHp());
    }
    @Test public void lateStageCountsNeverWrapAndDamageUsesSameRealUnit(){
        VirusModel m=start(150,VirusBalance.NIGHTMARE);
        assertTrue(m.stageHp()>=1_000_000_000_000L);
        quiet(m,5);
        assertTrue(m.viruses.size()>0);
        int ix=-1;
        for(int i=0;i<m.viruses.size();i++)if(m.roles.shieldSource(m.viruses.get(i))==null){ix=i;break;}
        assertTrue(ix>=0);
        long before=m.remainingHp();
        m.hit(ix,2);
        assertEquals(m.healthUnit*2,before-m.remainingHp());
        assertTrue(m.remainingHp()<m.stageHp());
    }
    @Test public void endlessAfterFinalStageDoesNotResetToBeginnerEnemies() {
        VirusModel m=start(150,VirusBalance.ENDLESS);
        m.shotClock=Float.MAX_VALUE;m.invulnerable=Float.MAX_VALUE;
        for(int i=0;i<6000&&m.level==150;i++){
            m.step(1f/60f);
            for(int j=m.viruses.size()-1;j>=0;j--){
                VirusModel.Virus v=m.viruses.get(j);
                if(v.y<48)continue;
                v.shield=0;m.hit(j,1_000_000);
            }
        }
        assertEquals(151,m.level);
        assertEquals(121,m.plan.stage);
        assertTrue(m.stageHp()>m.plan.totalHp);
        assertEquals(m.stageHp(),m.remainingHp());
    }
    @Test public void allPlannedCountsDrainPreciselyNoUntrackedEnemies(){
        VirusModel m=start(5,0);
        m.shotClock=Float.MAX_VALUE;m.invulnerable=Float.MAX_VALUE;
        for(int i=0;i<3600&&m.state==VirusModel.RUNNING;i++){
            m.step(1f/60f);
            for(int j=m.viruses.size()-1;j>=0;j--){
                if(m.viruses.get(j).y<48)continue;
                VirusModel.Virus v=m.viruses.get(j);
                v.shield=0;m.hit(j,1_000_000);
            }
        }
        assertEquals(VirusModel.WON,m.state);
        assertEquals(m.plan.enemyCount,m.spawned);assertEquals(m.plan.enemyCount,m.kills);
        assertEquals(0L,m.unspawnedHp);assertEquals(0L,m.remainingHp());
    }
}
