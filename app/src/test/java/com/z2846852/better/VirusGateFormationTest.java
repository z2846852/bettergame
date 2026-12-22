package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public final class VirusGateFormationTest {
    private static final float DT=1f/60f;
    private static VirusModel start(int level){
        VirusModel m=new VirusModel();m.rebuilt=true;
        m.start(level,1,1,VirusModel.NONE,1);
        m.configure(VirusBalance.NORMAL,VirusModel.NONE,1,0,false);
        m.loadout.begin(VirusRebuildEquipment.RAIL);
        return m;
    }
    private static VirusModel.Virus firstWindup(VirusModel m){
        for(int t=0;t<900&&m.state==VirusModel.RUNNING;t++){
            m.step(DT);
            for(VirusModel.Virus v:m.viruses)if(v.gate.state==VirusGateFormation.WINDUP)return v;
        }
        throw new AssertionError("No marked carrier entered the opening wave of L"+m.level);
    }

    /** Normal campaign entry and real steering, rank 1, no fake HP, clock or shield. */
    @Test public void stageSevenDodgeOrInterceptNotJustMoreHP(){
        for(int choice=0;choice<3;choice++){
            VirusModel m=start(7);m.aim(16,535);
            VirusModel.Virus carrier=firstWindup(m);
            VirusGateFormation gate=carrier.gate;
            assertEquals(1,gate.pattern);
            assertTrue(gate.hits(m.shipX,m.shipY,VirusModel.SHIP_R));
            float lock=gate.lanes[0],eta=gate.clock;
            int hits=m.damageSerial;
            for(int t=0;t<Math.ceil(eta/DT)+3&&m.state==VirusModel.RUNNING;t++){
                if(choice==1)m.aim(lock+85,535);
                // Don't call hit() or mutate HP. Intercept via actual auto-fire.
                if(choice==2)m.aim(carrier.x+carrier.vx*.11f,carrier.y+98);
                m.step(DT);
            }
            assertEquals("lane tracked escape movement",lock,gate.lanes[0],.001f);
            if(choice==0){
                assertEquals(VirusGateFormation.STRIKE,gate.state);assertEquals(hits+1,m.damageSerial);
                assertEquals(VirusModel.DAMAGE_GATE,m.lastDamage);
            }else if(choice==1){
                assertEquals(VirusGateFormation.STRIKE,gate.state);assertEquals(hits,m.damageSerial);
            }else{
                assertTrue("real intercept should break or destroy transmitter; state="+gate.state+" armor="+gate.armor,
                        gate.state==VirusGateFormation.BROKEN||gate.state==VirusGateFormation.SPENT&&gate.armor==0);
                assertTrue("source or its nearby escorts should have been staggered",
                        carrier.slow>0||m.viruses.stream().anyMatch(v->v.slow>0));
                assertEquals(hits,m.damageSerial);
            }
        }
    }

    @Test public void campaignSpreadsMechanicsWithoutOverwritingTeachingWaves(){
        int[] patterns=new int[4];
        for(int s=1;s<=150;s++){
            int slots=0;
            for(VirusStagePlan.Wave wave:VirusStagePlan.plan(s,0).waves){
                if(wave.gateSlot<0){assertEquals(0,wave.gatePattern);continue;}
                assertEquals(0,wave.encounter);
                VirusStagePlan.Spawn carrier=wave.spawns.get(wave.gateSlot);
                assertTrue(carrier.role==VirusModel.BASIC||carrier.role==VirusModel.HEAVY||carrier.role==VirusModel.FAST);
                assertTrue(wave.gatePattern>=1&&wave.gatePattern<=3);patterns[wave.gatePattern]++;slots++;
            }
            assertTrue(slots<=1);
            if(s<=3||s==9)assertEquals(0,slots);
        }
        for(int i=1;i<=3;i++)assertTrue("campaign never uses pattern "+i,patterns[i]>=10);
    }

    @Test public void higherTierHasRealGapEvenNearBothWalls(){
        for(float shipX:new float[]{14,115,180,241,346}){
            VirusModel m=start(40);m.shipX=shipX;
            VirusModel.Virus v=new VirusModel.Virus(185,125,0,0,17,100,0,1);
            v.type=VirusModel.HEAVY;v.gate.pattern=3;m.viruses.add(v);
            v.gate.tick(m,v,.31f);
            float[] lanes=v.gate.lanes;
            assertEquals(VirusGateFormation.WINDUP,v.gate.state);
            assertTrue(v.gate.hits(shipX,500,11));
            for(int i=0;i<3;i++){
                assertTrue(v.gate.hits(lanes[i],450,11));
                if(i>0)assertFalse("no body-width escape corridor",v.gate.hits((lanes[i-1]+lanes[i])/2,450,11));
            }
            assertFalse(v.gate.hits(lanes[0],100,11));
        }
    }

    @Test public void bossPhaseKeepsItsSignatureAndJamCancelsGateOnLastTick(){
        VirusModel m=start(5);
        VirusModel.Virus v=new VirusModel.Virus(200,180,0,0,41,175,0,1);
        m.viruses.add(v);v.type=VirusModel.BOSS;v.skillClock=0;
        assertFalse(v.gate.bossTurn(m,v)); // no phase 1 gate
        v.phase=1;v.warning=.5f;
        assertFalse(v.gate.bossTurn(m,v)); // no overlap with a real normal cast
        v.warning=0;assertTrue(v.gate.bossTurn(m,v));
        assertEquals(2,v.gate.pattern);int hits=m.damageSerial;
        v.gate.tick(m,v,v.gate.clock-.01f);
        assertTrue("real jammer should recognize charging boss",m.loadout.use(m,VirusRebuildEquipment.JAMMER));
        v.gate.tick(m,v,.03f);
        assertEquals(VirusGateFormation.BROKEN,v.gate.state);
        assertEquals(hits,m.damageSerial);
        v.gate.tick(m,v,1.2f);v.tactics.jam=0;v.skillClock=0;v.casts++;
        assertFalse(v.gate.bossTurn(m,v));
        v.casts++;assertTrue(v.gate.bossTurn(m,v));
        assertEquals(VirusGateFormation.WINDUP,v.gate.state);
    }

    @Test public void gateStrikesOnlyOnce(){
        VirusModel m=start(16);VirusModel.Virus v=new VirusModel.Virus(218,167,0,0,16,90,0,1);
        v.gate.pattern=1;m.viruses.add(v);
        v.gate.tick(m,v,.31f);v.gate.tick(m,v,v.gate.clock+.01f);
        assertEquals(1,m.damageSerial);
        // Even a zero-invulnerability observer won't collect repeat damage during the visible tail.
        for(int i=0;i<180;i++){m.invulnerable=0;v.gate.tick(m,v,DT);}
        assertEquals(1,m.damageSerial);assertEquals(VirusGateFormation.SPENT,v.gate.state);
    }
}
