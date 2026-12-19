package com.z2846852.better;

import android.content.SharedPreferences;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;
import org.junit.Test;
import static org.junit.Assert.*;

/** Isolated preference transaction and once-per-run reward checks. */
public class VirusRunTest {
    private static final class MemoryStore {
        final Map<String,Object> values=new HashMap<>();
        boolean fail;
        final SharedPreferences prefs=(SharedPreferences)Proxy.newProxyInstance(
            SharedPreferences.class.getClassLoader(),new Class<?>[]{SharedPreferences.class},(p,m,args)->{
                String n=m.getName();
                if(n.equals("getAll"))return new HashMap<>(values);
                if(n.equals("contains"))return values.containsKey(args[0]);
                if(n.startsWith("get")&&args!=null&&args.length==2)return values.getOrDefault(args[0],args[1]);
                if(!n.equals("edit"))throw new UnsupportedOperationException(n);
                Map<String,Object> staged=new HashMap<>(values);
                return Proxy.newProxyInstance(SharedPreferences.Editor.class.getClassLoader(),new Class<?>[]{SharedPreferences.Editor.class},(q,e,a)->{
                    String op=e.getName();
                    if(op.startsWith("put")){staged.put((String)a[0],a[1]);return q;}
                    if(op.equals("remove")){staged.remove(a[0]);return q;}
                    if(op.equals("clear")){staged.clear();return q;}
                    if(op.equals("commit")||op.equals("apply")){
                        if(!fail){values.clear();values.putAll(staged);}
                        return op.equals("commit")?!fail:null;
                    }
                    throw new UnsupportedOperationException(op);
                });
            });
    }

    @Test public void oneRescuePreservesRoundAndRestoresProtection(){
        VirusModel m=new VirusModel();m.start(4,2,1,1,1);m.configure(0,2,1,0,false);
        VirusRun attempt=new VirusRun(m);assertFalse(attempt.settle());assertFalse(attempt.revive());
        m.shipX=162;m.shipY=475;m.time=14;m.coins=17;m.kills=3;m.shields=0;
        assertTrue(m.takeHit());assertTrue(attempt.canRescue());assertTrue(attempt.revive());
        assertFalse(attempt.revive());assertFalse(attempt.settle());
        assertEquals(VirusModel.RUNNING,m.state);assertEquals(17,m.coins);assertEquals(3,m.kills);
        assertEquals(14,m.time,0);assertEquals(162,m.shipX,0);assertEquals(475,m.shipY,0);
        assertEquals(1,m.shields);assertEquals(4,m.invulnerable,0);assertEquals(3,m.rateBoost,0);
        assertEquals(1,m.side);assertEquals(2,m.side2);assertFalse(m.takeHit());assertEquals(1,m.shields);
        m.invulnerable=0;m.shields=0;assertTrue(m.takeHit());
        assertFalse(attempt.revive());assertTrue(attempt.settle());assertFalse(attempt.settle());assertEquals(20,attempt.reward());
    }
    @Test public void abandoningRescueIsFinalAndCannotClaimBonus(){
        VirusModel m=new VirusModel();m.start(4,1,1,0,1);m.state=VirusModel.LOST;m.coins=58;
        VirusRun ticket=new VirusRun(m);assertTrue(ticket.settle());assertFalse(ticket.revive());assertEquals(58,ticket.reward());
        assertFalse(ticket.claim(VirusRun.POWER,new VirusProfile(new MemoryStore().prefs,false)));
    }
    @Test public void allRewardChoicesAreOptionalMutuallyExclusiveAndPersistent(){
        for(int choice=-1;choice<=2;choice++){
            MemoryStore storage=new MemoryStore();VirusProfile p=new VirusProfile(storage.prefs,false);
            VirusModel m=new VirusModel();m.start(1,1,1,0,1);m.coins=23;m.state=VirusModel.WON;
            VirusRun ticket=new VirusRun(m);assertFalse(ticket.claim(VirusRun.POWER,p));
            assertTrue(ticket.settle());assertFalse(ticket.settle());assertFalse(ticket.revive());
            int reward=ticket.reward();p.coins+=reward;
            if(choice>=0){
                assertTrue(ticket.claim(choice,p));
                for(int repeated=0;repeated<=2;repeated++)assertFalse(ticket.claim(repeated,p));
            }
            assertTrue(p.save());VirusProfile saved=new VirusProfile(storage.prefs,false);
            assertEquals(choice==VirusRun.POWER?2:1,saved.power);assertEquals(choice==VirusRun.RATE?2:1,saved.rate);
            assertEquals(100+reward*(choice==VirusRun.GOLD?2:1),saved.coins);
        }
    }
    @Test public void maxLevelDoesNotConsumeBonusAndGoldCannotWrap(){
        VirusModel m=new VirusModel();m.start(150,100,100,0,1);m.state=VirusModel.WON;
        VirusRun ticket=new VirusRun(m);assertTrue(ticket.settle());VirusProfile p=new VirusProfile(new MemoryStore().prefs,false);
        p.power=100;p.coins=Integer.MAX_VALUE-4;
        assertFalse(ticket.claim(VirusRun.POWER,p));assertFalse(ticket.claim(27,p));
        assertTrue(ticket.claim(VirusRun.GOLD,p));assertEquals(Integer.MAX_VALUE,p.coins);
    }
    @Test public void newJourneySurvivesReopenAndOldCampaignCanBeRestored(){
        MemoryStore original=new MemoryStore(),fresh=new MemoryStore();VirusSlots slots=new VirusSlots(original.prefs,fresh.prefs);
        VirusProfile p=slots.read(false);p.stage=61;p.power=56;p.side=4;p.coins=40384;p.weapon[4]=44;p.kills=1024;p.owned[3]=4;p.equipped[1]=0;
        assertTrue(p.save());p.prefs.edit().putInt("shipSkin",3).putBoolean("haptics",false).commit();
        assertFalse(slots.usingFresh());assertFalse(slots.hasFresh());assertTrue(slots.reset());
        VirusSlots reopened=new VirusSlots(original.prefs,fresh.prefs);assertTrue(reopened.usingFresh());assertTrue(reopened.hasFresh());
        p=reopened.read(false);
        assertEquals(1,p.stage);assertEquals(1,p.power);assertEquals(0,p.side);assertEquals(100,p.coins);
        assertEquals(0,p.kills);assertEquals(-1,p.owned[3]);assertEquals(-1,p.equipped[1]);assertEquals(3,p.prefs.getInt("shipSkin",0));
        assertFalse(p.prefs.getBoolean("haptics",true));p.stage=4;assertTrue(p.save());assertTrue(reopened.activate(false));
        p=slots.read(false);assertEquals(61,p.stage);assertEquals(56,p.power);assertEquals(44,p.weapon[4]);
        assertEquals(1024,p.kills);assertEquals(4,p.owned[3]);assertEquals(40384,p.coins);
        assertTrue(slots.activate(true));assertEquals(4,slots.read(false).stage);assertTrue(slots.reset());assertEquals(1,slots.read(false).stage);
        assertTrue(slots.activate(false));assertEquals(61,slots.read(false).stage);
    }
    @Test public void bestStarsArePerSavePerModeAndNeverLostOnAReplay(){
        MemoryStore original=new MemoryStore(),fresh=new MemoryStore();VirusSlots slots=new VirusSlots(original.prefs,fresh.prefs);
        VirusProfile profile=slots.read(false);
        for(int expected:new int[]{3,2,1}){
            VirusModel m=new VirusModel();m.start(1,1,1,0,1);VirusRun run=new VirusRun(m);
            if(expected==1){m.shields=0;assertTrue(m.takeHit());assertTrue(run.revive());}
            else if(expected==2)assertFalse(m.takeHit());
            else{m.skill(2);assertFalse(m.takeHit());}
            assertEquals(0,run.stars());m.state=VirusModel.WON;assertTrue(run.settle());assertEquals(expected,run.stars());
            profile.recordStars(0,1,run.stars());assertTrue(profile.save());assertEquals(3,profile.stars(0,1));
            assertEquals(0,profile.stars(0,2));assertEquals(0,profile.stars(1,1));
        }
        assertTrue(slots.reset());assertEquals(0,slots.read(false).stars(0,1));
        assertTrue(slots.activate(false));assertEquals(3,slots.read(false).stars(0,1));
    }
    @Test public void failedSwitchLeavesBothCampaignsUntouched(){
        MemoryStore original=new MemoryStore(),fresh=new MemoryStore();
        original.values.put("level",61);
        fresh.values.put("level",14);
        fresh.values.put("coins",972);
        original.fail=true;
        VirusSlots slots=new VirusSlots(original.prefs,fresh.prefs);
        assertFalse(slots.reset());
        assertFalse(slots.usingFresh());
        assertEquals(61,slots.read(false).stage);
        assertEquals(14,fresh.values.get("level"));
        assertEquals(972,fresh.values.get("coins"));
    }

    @Test public void resetFailureDoesNotActivateFreshSlot(){
        MemoryStore original=new MemoryStore(),fresh=new MemoryStore();VirusSlots slots=new VirusSlots(original.prefs,fresh.prefs);
        fresh.fail=true;assertFalse(slots.reset());assertFalse(slots.usingFresh());assertEquals(30,slots.read(true).stage);
        fresh.fail=false;assertTrue(slots.reset());assertEquals(1,slots.read(true).stage);
        assertTrue(slots.activate(false));assertEquals(30,slots.read(true).stage);
    }
}

