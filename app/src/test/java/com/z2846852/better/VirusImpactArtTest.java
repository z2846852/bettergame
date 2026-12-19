package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

/** Presentation events must reflect, not alter, simulation outcomes. */
public class VirusImpactArtTest {
    @Test public void aConsumedShieldIsDifferentFromUnshieldedDefeat(){
        VirusModel m=new VirusModel();
        m.start(3,2,2,VirusModel.NONE,1);
        assertFalse(m.takeHit());
        assertEquals(0,m.shields);
        assertEquals(1,m.shieldSerial);
        assertEquals(1,m.damageSerial);
        assertEquals(VirusModel.RUNNING,m.state);
        assertTrue(m.fx.stream().anyMatch(f->f.kind==VirusModel.FX_SHIELD_BREAK
                && f.x==m.shipX && f.y==m.shipY));
        assertFalse(m.takeHit());
        assertEquals(1,m.damageSerial);
        m.fx.clear();
        m.invulnerable=0;
        assertTrue(m.takeHit());
        assertEquals(VirusModel.LOST,m.state);
        assertEquals(2,m.damageSerial);
        assertTrue(m.fx.stream().noneMatch(f->f.kind==VirusModel.FX_SHIELD_BREAK));
    }

    @Test public void bossRuptureIsAnchoredWithoutAWholeScreenFlash(){
        VirusModel m=new VirusModel();
        m.start(5,2,2,VirusModel.NONE,1);
        var boss=new VirusModel.Virus(124,190,0,0,44,48,0,0xFFFFCB77);
        boss.type=VirusModel.BOSS;
        m.viruses.add(boss);
        m.hit(0,200);
        assertEquals(1,m.kills);
        assertEquals(20,m.coins);
        assertEquals(1,m.bossSerial);
        assertEquals(0,m.screenFlash,0);
        assertTrue(m.fx.stream().anyMatch(f->f.kind==VirusModel.FX_BOSS_RUPTURE
                && f.x==124 && f.y==190));
        assertTrue(m.fx.stream().noneMatch(f->f.kind==VirusModel.FX_SHIELD_BREAK));
    }
}
