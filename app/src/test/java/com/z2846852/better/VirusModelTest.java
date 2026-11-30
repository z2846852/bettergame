package com.z2846852.better;
import org.junit.Test;
import static org.junit.Assert.*;
public class VirusModelTest {
    @Test public void splitAndReward(){
        VirusModel m=new VirusModel();m.start(1,1,1,0,1);
        m.viruses.add(new VirusModel.Virus(100,100,0,20,37,30,2,1));
        m.hit(0,30);assertEquals(2,m.viruses.size());assertEquals(3,m.coins);
        for(VirusModel.Virus v:m.viruses){assertEquals(1,v.depth);assertEquals(10,v.hp);}
        m.hit(0,10);assertEquals(3,m.viruses.size());assertEquals(5,m.coins);
    }
    @Test public void touchAndWallBounds(){
        VirusModel m=new VirusModel();m.start(1,1,1,0,1);m.aim(-100,900);
        assertEquals(14f,m.targetX,0);assertEquals(582f,m.targetY,0);
        m.spawnClock=100;m.viruses.add(new VirusModel.Virus(19,180,-200,0,18,100,0,1));
        m.step(.03f);assertEquals(18f,m.viruses.get(0).x,0);assertTrue(m.viruses.get(0).vx>0);
    }
    @Test public void winAndCollision(){
        VirusModel m=new VirusModel();m.start(1,1,1,0,1);m.spawned=m.total;m.step(.01f);assertEquals(VirusModel.WON,m.state);
        m.start(1,1,1,0,1);m.spawnClock=100;m.viruses.add(new VirusModel.Virus(m.shipX,m.shipY,0,0,20,999,0,1));m.step(.01f);assertEquals(VirusModel.LOST,m.state);
    }
    @Test public void weaponUnlockAndGrowth(){
        VirusModel m=new VirusModel();m.start(1,1,1,VirusModel.LASER,1);assertEquals(0,m.side);
        m.start(7,5,1,VirusModel.LASER,1);assertEquals(VirusModel.LASER,m.side);m.fire();assertEquals(2,m.shots.size());
        assertTrue(VirusModel.hpFor(10,1)>VirusModel.hpFor(1,1));assertTrue(VirusModel.reward(2,true,20)>VirusModel.reward(2,false,20));
    }
}
