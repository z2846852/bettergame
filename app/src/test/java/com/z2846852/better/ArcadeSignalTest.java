package com.z2846852.better;
import org.junit.Test;
import static org.junit.Assert.*;

public final class ArcadeSignalTest {
    @Test public void leavingSameAnnouncedRailInsteadOfStayingChangesConsequence(){
        ArcadeSignal hit=new ArcadeSignal(), safe=new ArcadeSignal();
        assertEquals(ArcadeSignal.TELL,hit.step(3.3f,1,false,.5f,.03f));
        assertEquals(ArcadeSignal.TELL,safe.step(3.3f,1,false,.5f,.03f));
        assertEquals(ArcadeSignal.NONE,safe.step(.7f,1,false,.9f,.03f));
        assertEquals(hit.left,safe.left,0); assertEquals(hit.right,safe.right,0);
        assertEquals(ArcadeSignal.HIT,hit.step(1.5f,1,false,.5f,.03f));
        assertEquals(ArcadeSignal.DODGED,safe.step(.9f,1,false,.9f,.03f));
        assertEquals(ArcadeSignal.NONE,safe.step(.2f,1,false,.9f,.03f));
    }
    @Test public void forkChangesWhereThePlayerIsSafe(){
        ArcadeSignal a=new ArcadeSignal();
        a.step(.02f,2,false,.15f,.03f);
        assertEquals(ArcadeSignal.TELL,a.step(3.1f,2,false,.15f,.03f));
        assertEquals(ArcadeSignal.FORK,a.kind);assertTrue(a.forkLeft>a.right);
        assertEquals(ArcadeSignal.DODGED,a.step(1.5f,2,false,.5f,.03f));
    }
    @Test public void pulseCancelsExactlyOneAnnouncedLiveThreat(){
        ArcadeSignal a=new ArcadeSignal();
        assertEquals(ArcadeSignal.NONE,a.interrupt());
        a.step(3.3f,1,false,.5f,.03f);
        assertEquals(ArcadeSignal.BROKEN,a.interrupt());
        assertEquals(ArcadeSignal.NONE,a.interrupt());
        assertEquals(ArcadeSignal.NONE,a.step(1.6f,1,false,.5f,.03f));
    }
    @Test public void bossOnlyThreatensWhilePresentAndUsesActualHull(){
        ArcadeSignal a=new ArcadeSignal();
        assertEquals(ArcadeSignal.NONE,a.step(4,5,false,.5f,.03f));
        a.step(.01f,5,true,.5f,.03f);
        assertEquals(ArcadeSignal.TELL,a.step(1.5f,5,true,.5f,.03f));
        assertEquals(ArcadeSignal.BOSS,a.kind);
        assertEquals(ArcadeSignal.HIT,a.step(1.5f,5,true,a.right+.025f,.030f));
        assertEquals(ArcadeSignal.NONE,a.step(2f,6,false,.5f,.03f));
        a.reset();assertEquals(0,a.serial);assertEquals(ArcadeSignal.NONE,a.phase);
    }
}
