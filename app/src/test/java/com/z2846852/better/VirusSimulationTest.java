package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

/** Deterministic scripted player, not a human win-rate prediction. */
public class VirusSimulationTest {
    @Test public void campaignSweep(){
        int wins=0,runs=0;
        int[] stages={1,5,10,15,20,25,30,40,60,90,120,150};
        for(int stage:stages)for(int mode=0;mode<3;mode++){
            VirusModel m=new VirusModel();int lv=Math.min(100,Math.max(1,(int)(stage*.70)+2));
            int side=stage>=7?3:stage>=4?2:stage>=2?1:0,second=stage>=13?5:stage>=10?4:0;
            m.start(stage,lv,lv,side,lv);m.configure(mode,second,lv,15,true);
            int ticks=0,peak=0;long start=System.nanoTime();
            while(m.state==VirusModel.RUNNING&&ticks<120*220){
                if(ticks%12==0){
                    VirusModel.Virus target=null;float best=Float.MAX_VALUE;
                    for(VirusModel.Virus v:m.viruses){if(v.y>=m.shipY-25)continue;float score=Math.abs(v.x-m.shipX)+Math.abs(v.y-m.shipY)*.3f;if(score<best){best=score;target=v;}}
                    float x=target==null?180:target.x;float y=525;
                    for(VirusModel.Virus v:m.viruses)if(Math.hypot(v.x-m.shipX,v.y-m.shipY)<v.r+58){x=m.shipX<v.x?Math.max(18,m.shipX-65):Math.min(342,m.shipX+65);if(m.skillCharges>0&&m.invulnerable<=0)m.skill(2);break;}
                    m.aim(x,y);
                }
                m.step(1f/120);ticks++;peak=Math.max(peak,m.viruses.size());
                assertTrue(m.viruses.size()<=VirusModel.MAX_VIRUSES);assertTrue(m.shots.size()<=VirusModel.MAX_SHOTS);assertTrue(m.hazards.size()<=60);assertTrue(m.bursts.size()<=VirusModel.MAX_PARTICLES);assertTrue(m.fx.size()<=VirusModel.MAX_FX);assertTrue(m.populationBudget()<=VirusModel.MAX_VIRUSES);assertTrue(Float.isFinite(m.shipX)&&Float.isFinite(m.shipY));
            }
            runs++;if(m.state==VirusModel.WON)wins++;
            System.out.printf(java.util.Locale.US,"stage=%d mode=%d build=%d outcome=%d seconds=%.1f kills=%d reward=%d peakViruses=%d recycled=%d simulationMs=%d%n",stage,mode,lv,m.state,ticks/120.0,m.kills,m.settleReward(m.state==VirusModel.WON),peak,m.recycleCount,(System.nanoTime()-start)/1000000);
        }
        System.out.println("SCRIPTED SWEEP "+wins+"/"+runs+" wins; outcome is diagnostic, not a human win-rate assertion.");
        assertEquals(36,runs);
    }
}
