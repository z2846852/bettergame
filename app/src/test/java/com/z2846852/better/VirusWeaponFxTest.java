package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

public class VirusWeaponFxTest {
    private static VirusModel fresh(){
        VirusModel m=new VirusModel();
        m.start(1,1,1,VirusModel.NONE,1);
        m.spawned=0;
        m.spawnClock=100;
        return m;
    }

    private static VirusModel.Virus enemy(VirusModel m,float x,float y){
        VirusModel.Virus v=new VirusModel.Virus(x,y,0,0,14,10000,0,0xFFD12C7E);
        m.viruses.add(v);
        return v;
    }

    private static VirusModel.Fx fx(VirusModel m,int kind){
        for(VirusModel.Fx f:m.fx)if(f.kind==kind)return f;
        throw new AssertionError("Missing effect kind "+kind);
    }

    @Test public void everyEquippedWeaponEmitsDistinctRealStepSignature(){
        int[] shotCounts={0,7,4,0,0,0,0,7,4,0};
        for(int kind=VirusModel.SPREAD;kind<=VirusModel.BLADE;kind++){
            VirusModel m=fresh();
            enemy(m,m.shipX,m.shipY-55);
            m.side=kind;
            m.shotClock=100;
            for(int i=0;i<240&&m.weaponSerial[kind]==0;i++)m.step(1f/120);
            VirusModel.Fx f=fx(m,VirusModel.FX_SIDE+kind-1);
            assertTrue(f.full>.19f&&f.full<.65f);
            assertEquals(1,m.weaponSerial[kind]);
            int n=0;for(VirusModel.Shot shot:m.shots)if(shot.kind==kind)n++;
            assertEquals("kind "+kind,shotCounts[kind],n);
        }
    }

    @Test public void targetlessWeaponsAreQuietAndDoNotPaintPhantomHits(){
        for(int id:new int[]{VirusModel.CHAIN,VirusModel.GRAVITY,VirusModel.FROST,VirusModel.BLADE}){
            VirusModel m=fresh();
            m.fireWeapon(id,1);
            assertEquals(0,m.weaponSerial[id]);
            assertTrue(m.fx.isEmpty());
        }
    }

    @Test public void bladeStaysQuietAndReadyUntilAnEnemyEntersReachOnEitherMount(){
        for(boolean secondary:new boolean[]{false,true}){
            VirusModel m=fresh();m.shotClock=100;
            if(secondary)m.side2=VirusModel.BLADE;
            else m.side=VirusModel.BLADE;
            VirusModel.Virus far=enemy(m,m.shipX,m.shipY-110);
            m.step(1f/120);
            assertEquals(0,m.weaponSerial[VirusModel.BLADE]);
            assertEquals(far.maxHp,far.hp);
            assertTrue(m.fx.isEmpty());
            VirusModel.Virus near=enemy(m,m.shipX+48,m.shipY+17);
            for(int i=0;i<6;i++)m.step(1f/120);
            assertEquals(1,m.weaponSerial[VirusModel.BLADE]);
            assertTrue(near.hp<near.maxHp);
            assertEquals(far.maxHp,far.hp);
        }
    }

    @Test public void laserDrawsTheActualFiredLaneAndDoesNotFollowCurrentShip(){
        VirusModel m=fresh();
        float sx=m.shipX,sy=m.shipY;
        VirusModel.Virus a=enemy(m,sx+25,sy-100),b=enemy(m,sx+35,sy-100);
        m.fireWeapon(VirusModel.LASER,1);
        VirusModel.Fx beam=fx(m,VirusModel.FX_SIDE+VirusModel.LASER-1);
        m.shipX-=40;m.shipY-=50;
        assertTrue(a.hp<a.maxHp);
        assertEquals(b.maxHp,b.hp);
        assertEquals(sx,beam.x,0);
        assertEquals(sy,beam.y,0);
        assertEquals(44,beam.y2,0);
        assertEquals(15,beam.size,0);
    }

    @Test public void chainAndFieldsUseRealEnemyAndRadius(){
        VirusModel m=fresh();
        VirusModel.Virus target=enemy(m,m.shipX,m.shipY-100);
        VirusModel.Virus inside=enemy(m,m.shipX+70,m.shipY-107),outside=enemy(m,m.shipX+91,m.shipY-130);
        m.fireWeapon(VirusModel.FROST,1);
        VirusModel.Fx ice=fx(m,VirusModel.FX_SIDE+VirusModel.FROST-1);
        assertEquals(156,ice.size,0);
        assertEquals(target.x,ice.x,0);
        assertEquals(target.y,ice.y,0);
        assertEquals(2.8f,inside.slow,0);
        assertEquals(0,outside.slow,0);
        m.fireWeapon(VirusModel.CHAIN,1);
        boolean realEndpoint=false;
        for(VirusModel.Fx f:m.fx)if(f.kind==VirusModel.FX_SIDE+VirusModel.CHAIN-1
                &&f.x2==target.x&&f.y2==target.y)realEndpoint=true;
        assertTrue(realEndpoint);
    }

    @Test public void missileAndFissionEffectsFollowAnActualCollision(){
        for(int kind:new int[]{VirusModel.MISSILE,VirusModel.FISSION}){
            VirusModel m=fresh();
            m.shotClock=m.sideClock=100;
            VirusModel.Virus v=enemy(m,m.shipX,m.shipY-80);
            m.shots.add(new VirusModel.Shot(v.x,v.y+.1f,0,-5,3,1,kind));
            m.step(1f/120);
            assertEquals(v.maxHp-1,v.hp);
            assertTrue(m.shots.isEmpty());
            VirusModel.Fx impact=fx(m,kind==VirusModel.MISSILE?VirusModel.FX_MISSILE_POP:VirusModel.FX_FISSION_POP);
            assertEquals(v.x,impact.x,.1f);
            assertEquals(v.y,impact.y,.15f);
        }
    }

    @Test public void effectsStayBoundedAndExpireWithGameplayClock(){
        VirusModel m=fresh();
        enemy(m,m.shipX,m.shipY-55);
        for(int repeat=0;repeat<400;repeat++)m.fireWeapon(VirusModel.CHAIN,1);
        assertTrue(m.fx.size()<=VirusModel.MAX_FX);
        m.viruses.clear();
        m.shotClock=m.sideClock=m.side2Clock=100;
        for(int i=0;i<120;i++)m.step(1f/120);
        for(VirusModel.Fx f:m.fx)assertTrue(f.kind<VirusModel.FX_SIDE);
    }
}
