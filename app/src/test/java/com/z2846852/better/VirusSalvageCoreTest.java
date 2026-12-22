package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public final class VirusSalvageCoreTest {
    private static VirusModel game(){
        VirusModel m=new VirusModel();m.rebuilt=true;m.start(1,1,1,0,1);
        m.configure(VirusBalance.NORMAL,0,1,0,false);return m;
    }
    private static VirusModel.Virus virus(VirusModel m,float x,float y,int hp){
        VirusModel.Virus v=new VirusModel.Virus(x,y,0,0,12,hp,0,0);m.viruses.add(v);return v;
    }
    private static void offer(VirusModel m,float x,float y){
        VirusModel.Virus v=virus(m,x,y,1);m.hit(m.viruses.indexOf(v),10);assertTrue(m.salvage.active);
    }
    @Test public void realOpeningAndValidShipSteeringCanInterceptCore(){
        VirusModel m=game();
        // Run an actual stage: track targets using aim, never call manual damage or spawn.
        for(int i=0;i<3600&&m.state==VirusModel.RUNNING&&!m.salvage.active;i++){
            VirusModel.Virus target=null;
            for(VirusModel.Virus v:m.viruses)if(v.y>47&&(target==null||v.type==VirusModel.HEALER))target=v;
            if(target!=null)m.aim(target.x+target.vx*.1f,Math.max(130,target.y+100));
            m.step(1f/120);
        }
        assertTrue("opening should produce a core without grinding",m.salvage.active);
        int serial=m.salvage.serial;
        for(int i=0;i<300&&m.salvage.active;i++){
            m.aim(m.salvage.x,m.salvage.y);m.step(1f/120);
        }
        assertEquals(1,m.salvage.guardSerial);assertTrue(m.invulnerable>0);
        assertFalse("same core cannot be claimed twice",m.salvage.detonate(m,serial));
    }
    @Test public void detonationIsLocalAndPerObjectNotPerTouch(){
        VirusModel m=game();VirusModel.Virus near=virus(m,172,120,100);
        VirusModel.Virus far=virus(m,300,120,100);offer(m,150,120);
        int serial=m.salvage.serial;
        assertFalse(m.salvage.accepts(304,535));assertTrue(m.salvage.accepts(152,120));
        assertFalse(m.salvage.detonate(m,serial-1));assertEquals(100,near.hp);
        assertTrue(m.salvage.detonate(m,serial));assertTrue(near.hp<100);assertEquals(100,far.hp);
        assertEquals(1,m.salvage.blastSerial);assertEquals(1,m.salvage.lastCount);
        assertEquals(0,m.salvage.guardSerial);assertFalse(m.salvage.detonate(m,serial));
    }
    @Test public void cannotIdleFarmSpawnUnderShipOrConvertAnExpiredCore(){
        VirusModel m=game();offer(m,m.shipX,m.shipY);int serial=m.salvage.serial;
        for(int i=0;i<78;i++)m.salvage.step(m,1f/120);
        assertTrue(m.salvage.active);assertEquals(0,m.salvage.guardSerial);
        m.shipX=20;m.salvage.step(m,.01f);m.shipX=m.salvage.x;m.shipY=m.salvage.y;
        m.shields=0;m.salvage.step(m,.01f);
        assertEquals(1,m.shields);assertEquals(1,m.salvage.guardSerial);assertFalse(m.salvage.detonate(m,serial));
        m.start(1,1,1,0,1);offer(m,90,110);
        for(int i=0;i<1000;i++)m.salvage.step(m,1f/120);
        assertFalse(m.salvage.active);assertFalse(m.salvage.detonate(m,m.salvage.serial));
        assertEquals(0,m.salvage.guardSerial);assertEquals(0,m.salvage.blastSerial);
    }
    @Test public void blastDoesNotDamageJustCreatedSplitChildrenOrBurstFarm(){
        VirusModel m=game();VirusModel.Virus split=virus(m,170,130,1);split.depth=1;
        for(int i=0;i<5;i++)virus(m,190,125,1);
        offer(m,150,130);int serial=m.salvage.serial;assertTrue(m.salvage.detonate(m,serial));
        assertEquals("children present after initial blast",2,m.viruses.size());
        assertEquals(serial,m.salvage.serial);assertFalse(m.salvage.active);
        assertTrue(m.kills>=6);
    }
    @Test public void settlementAndLegacyModeCannotSpawnOrSpend(){
        VirusModel m=game();offer(m,155,300);m.state=VirusModel.WON;
        assertFalse(m.salvage.detonate(m,m.salvage.serial));
        m.start(1,1,1,0,1);assertFalse(m.salvage.active);assertEquals(0,m.salvage.serial);
        m.rebuilt=false;virus(m,130,120,1);m.hit(0,2);assertFalse(m.salvage.active);
    }
}
