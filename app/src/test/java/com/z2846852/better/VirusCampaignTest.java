package com.z2846852.better;

import org.junit.Test;
import static org.junit.Assert.*;

/** Takes the same fixed 120Hz path as the view; not a human win-rate estimate. */
public class VirusCampaignTest {
    private void steer(VirusModel m){
        VirusModel.Virus target=null;float best=Float.MAX_VALUE;
        for(VirusModel.Virus v:m.viruses){
            if(v.y+v.r<44||v.y>m.shipY-25)continue;
            float score=Math.abs(v.x-m.shipX)*.67f+Math.abs(v.y-m.shipY)*.54f;
            if(score<best){best=score;target=v;}
        }
        float x=target==null?m.shipX:target.x+target.vx*Math.min(.52f,(m.shipY-target.y)/630);
        for(VirusModel.Virus v:m.viruses){
            if(Math.hypot(v.x-m.shipX,v.y-m.shipY)>=v.r+55)continue;
            x=m.shipX+(m.shipX<v.x?-65:65);
            if(m.invulnerable<=0&&m.skillCharges>0)m.skill(2);
            break;
        }
        for(VirusModel.Hazard h:m.hazards){
            if(!h.pulse||h.delay>.68f)continue;
            x=h.x+(h.x<180?76:-76);
        }
        m.aim(Math.max(m.shipX-56,Math.min(m.shipX+56,x)),525);
    }
    @Test public void completeOrdinaryCampaignWithoutAdsOrGrinding(){
        int[] upgrades={1,1,1,1};int coins=100,crystals=0,bosses=0;float longest=0;
        for(int level=1;level<=VirusBalance.MAX_STAGE;level++){
            int slots=level>=4?4:level>=2?3:2;
            while(level>1){
                int i=0;for(int j=1;j<slots;j++)if(upgrades[j]<upgrades[i])i=j;
                int cost=VirusBalance.cost(upgrades[i]),crystal=upgrades[i]%10==9?1:0;
                if(upgrades[i]>=100||coins<cost||crystals<crystal)break;
                coins-=cost;crystals-=crystal;upgrades[i]++;
            }
            VirusModel m=new VirusModel();
            m.start(level,upgrades[0],upgrades[1],slots>=3?VirusModel.SPREAD:0,upgrades[2]);
            m.configure(VirusBalance.NORMAL,slots==4?VirusModel.MISSILE:0,upgrades[3],0,false);
            for(int t=0;m.state==VirusModel.RUNNING&&t<120*105;t++){
                if(t%18==0)steer(m);
                m.step(1f/120);
                if(t%120==0)assertTrue(m.populationBudget()<=VirusModel.MAX_VIRUSES);
            }
            assertEquals("stage "+level+" at "+m.time+"s",VirusModel.WON,m.state);
            assertEquals(3,m.wave());bosses+=m.bossSerial;
            longest=Math.max(longest,m.time);
            coins+=m.settleReward(true);crystals+=level%5==0?3:1;
        }
        assertEquals(30,bosses);
        System.out.println("Ordinary route: 150 stages, 30 bosses, no ad, no retry; longest "+longest+"s");
    }
    @Test public void pulseStaysWhereItWarnedAndCanBeDodged(){
        for(boolean move:new boolean[]{false,true}){
            VirusModel m=new VirusModel();m.start(3,2,2,1,2);m.pulseClock=.01f;m.step(.02f);
            VirusModel.Hazard h=m.hazards.get(0);assertTrue(h.pulse&&h.delay>1.4f);float x=h.x;
            if(move)m.aim(x+75,m.shipY);
            for(int i=0;i<165;i++)m.step(1f/120);
            assertEquals(x,h.x,0);assertEquals(1,m.shields);
            for(int i=0;i<65;i++)m.step(1f/120);
            assertEquals(move?1:0,m.shields);
        }
    }
    @Test public void chainReactionAndExistingSkillDuration(){
        VirusModel m=new VirusModel();m.start(7,1,1,0,1);
        m.invulnerable=4;m.skill(2);assertEquals(4,m.invulnerable,0);
        m.boost=8;m.kills=11;
        for(int i=0;i<3;i++){
            VirusModel.Virus v=new VirusModel.Virus(50+75*i,120,0,50,15,20,0,1);
            v.type=VirusModel.EXPLOSIVE;m.viruses.add(v);
        }
        m.hit(0,20);m.step(.01f);
        assertEquals(14,m.kills);assertEquals(3,m.coins);assertTrue(m.boost>7.9f);
    }
    @Test public void chapterTitlesAndEntryWarning(){
        java.util.Set<String> titles=new java.util.HashSet<>();
        for(int level=1;level<=150;level++){
            assertTrue(titles.add(VirusBalance.title(level)));assertTrue(VirusBalance.hint(level).length()<=16);
            if(level%5!=0)continue;
            VirusModel m=new VirusModel();m.start(level,1,1,0,1);m.spawned=m.total-1;m.spawnBatch();
            assertTrue(m.bossAlert>1);assertTrue(m.viruses.isEmpty());
            for(int i=0;i<160;i++)m.step(1f/120);
            assertEquals(1,m.viruses.size());assertEquals(VirusModel.BOSS,m.viruses.get(0).type);
        }
    }
}

