package com.z2846852.better;
import org.junit.Test;
import static org.junit.Assert.*;
public class VirusModelTest {
 @Test public void splitAndReward(){VirusModel m=new VirusModel();m.start(1,1,1,0,1);m.viruses.add(new VirusModel.Virus(100,100,0,20,37,30,2,1));m.hit(0,30);assertEquals(2,m.viruses.size());assertEquals(3,m.coins);}
 @Test public void wallAndCollision(){VirusModel m=new VirusModel();m.start(1,1,1,0,1);m.aim(-100,900);assertEquals(14f,m.targetX,0);m.aim(m.shipX,m.shipY);m.spawnClock=100;m.viruses.add(new VirusModel.Virus(19,180,-200,0,18,100,0,1));m.step(.03f);assertEquals(18f,m.viruses.get(0).x,0);assertTrue(m.viruses.get(0).vx>0);m.viruses.clear();m.viruses.add(new VirusModel.Virus(m.shipX,m.shipY,0,0,20,999,0,1));m.step(.01f);assertEquals(0,m.shields);assertEquals(VirusModel.RUNNING,m.state);m.invulnerable=0;m.step(.01f);assertEquals(VirusModel.LOST,m.state);}
 @Test public void bossAndWin(){VirusModel m=new VirusModel();m.start(5,1,1,0,1);m.spawned=m.total-1;m.spawn();assertEquals(VirusModel.BOSS,m.viruses.get(0).type);m.hit(0,Integer.MAX_VALUE);assertEquals(1,m.bossSerial);m.step(.01f);assertEquals(VirusModel.WON,m.state);}
 @Test public void buildAndSkills(){VirusModel m=new VirusModel();m.start(30,25,20,3,25);m.configure(0,4,25,30,false);assertEquals(4,m.side2);m.skill(0);assertEquals(2,m.skillCharges);assertTrue(m.boost>0);m.fire();assertEquals(7,m.shots.size());m.skill(1);m.skill(2);m.skill(0);assertEquals(0,m.skillCharges);}
 @Test public void progressionAndPity(){assertEquals(18,VirusBalance.hp(1));assertEquals(472,VirusBalance.hp(30));assertTrue(VirusBalance.hp(150)>VirusBalance.hp(30));assertTrue(VirusBalance.cost(9)>VirusBalance.cost(8));assertEquals(3,VirusBalance.rarity(99,29));assertEquals(4,VirusBalance.rarity(0,0));assertEquals(0,VirusBalance.rarity(99,0));assertTrue(VirusBalance.damage(25)>VirusBalance.damage(1));}
 @Test public void endlessAdvance(){VirusModel m=new VirusModel();m.start(1,1,1,0,1);m.configure(3,0,1,0,false);m.spawned=m.total;m.step(.01f);assertEquals(2,m.level);assertEquals(VirusModel.RUNNING,m.state);}

 @Test public void eightBossPatternsAndGear(){
  for(int k=0;k<8;k++){VirusModel m=new VirusModel();m.start((k+1)*5,1,1,0,1);m.spawned=m.total-1;m.spawn();VirusModel.Virus b=m.viruses.get(0);assertEquals(k,b.bossKind);b.skillClock=0;m.bossTick(b,.01f);assertTrue(b.warning>0);m.bossTick(b,1);assertEquals(1,b.casts);}
  int[] q={4,-1,-1,4,-1,-1,4,-1,-1};VirusGear.Stats s=VirusGear.stats(q,new int[]{0,0,0});assertEquals(3,s.flame);assertTrue(s.damage>=25);assertTrue(s.crit>=15);
  assertEquals(1,VirusGear.evolution(1,7,20,20));assertEquals(2,VirusGear.evolution(6,4,20,20));assertEquals(0,VirusGear.evolution(1,7,19,20));
 }
 @Test public void endlessBeyondCampaignAndReward(){
  VirusModel m=new VirusModel();m.start(150,100,100,3,100);m.configure(3,5,100,0,false);m.spawned=m.total;m.step(.01f);assertEquals(151,m.level);assertEquals(VirusModel.RUNNING,m.state);assertTrue(m.settleReward(false)>0);assertEquals(1,m.endlessCleared);assertTrue(VirusBalance.endlessScale(200)>1);
 }

 @Test public void recyclePreservesIdentityAndDamage(){
    VirusModel m=new VirusModel();m.start(1,1,1,0,1);m.spawned=m.total;
    VirusModel.Virus v=new VirusModel.Virus(50,VirusModel.H+21,14,92,18,77,1,0xFF123456);v.hp=29;v.shield=7;
    m.viruses.add(v);m.step(.01f);assertSame(v,m.viruses.get(0));assertEquals(29,v.hp);assertEquals(7,v.shield);assertEquals(1,v.depth);assertEquals(1,v.passes);assertEquals(1,m.recycleCount);assertTrue(v.y<44);assertTrue(v.vy>0);assertEquals(0,m.coins);assertEquals(0,m.kills);assertEquals(m.total,m.spawned);assertEquals(VirusModel.RUNNING,m.state);
    v.y=VirusModel.H+21;m.step(.01f);assertEquals(2,m.recycleCount);assertEquals(29,v.hp);
 }
 @Test public void denseOpeningAndCapacity(){
    VirusModel m=new VirusModel();m.start(1,1,1,0,1);m.spawnBatch();assertEquals(3,m.spawned);assertEquals(24,m.total);
    m.spawnBatch();assertEquals(6,m.spawned);m.spawnBatch();assertEquals(9,m.spawned);assertEquals(3,VirusBalance.lanes(1));
    m.start(150,100,100,3,100);for(int i=0;i<100;i++)m.spawnBatch();assertTrue(m.populationBudget()<=VirusModel.MAX_VIRUSES);assertTrue(m.viruses.size()<=76);
    int index=-1;for(int i=0;i<m.viruses.size();i++)if(m.viruses.get(i).depth>0){index=i;break;}if(index>=0){int before=m.populationBudget();m.hit(index,Integer.MAX_VALUE);assertEquals(before,m.populationBudget());}
    for(int i=0;i<300;i++){m.effect(VirusModel.FX_BLAST,10,10,20,.4f,0xff00ff00);m.explode(20,20,0xffffffff,20);}assertTrue(m.fx.size()<=VirusModel.MAX_FX);assertTrue(m.bursts.size()<=VirusModel.MAX_PARTICLES);
 }

    @Test public void shieldCannotConsumeAnotherChargeWhileAlreadyAtFullStrength(){
        VirusModel m=new VirusModel();m.start(1,1,1,VirusModel.NONE,1);
        m.skill(2);m.skill(2);m.skill(2);
        assertEquals(2,m.skillCharges);
        assertEquals(1,m.skillSerial);
        assertEquals(2.5f,m.invulnerable,0);
        m.skill(0);m.skill(0);
        assertEquals(0,m.skillCharges);
        assertEquals(12f,m.boost,0);
    }
}
