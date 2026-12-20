package com.z2846852.better;

/** A ticket belongs to just one attempt, never to the profile or to an endless wave. */
final class VirusRun {
    static final int POWER=0,RATE=1,GOLD=2;
    final VirusModel model;
    private boolean rescued,settled,claimed;
    private int baseGold;
    VirusRun(VirusModel model){this.model=model;}
    boolean canRescue(){return model.state==VirusModel.LOST&&!settled&&!rescued;}
    boolean revive(){
        if(!canRescue())return false;
        rescued=true;model.state=VirusModel.RUNNING;model.shields=1;model.invulnerable=4f;
        model.targetX=model.shipX;model.targetY=model.shipY;
        model.rateBoost=Math.max(3f,model.rateBoost);
        model.hazards.removeIf(h->VirusModel.overlap(model.shipX,model.shipY,128,h.x,h.y,h.r));
        for(VirusModel.Virus v:model.viruses){
            float x=v.x-model.shipX,y=v.y-model.shipY,dist=(float)Math.hypot(x,y);
            if(dist>v.r+110)continue;
            v.vx=dist<1?0:140*x/dist;v.vy=dist<1?-160:140*y/dist;
            v.slow=Math.max(v.slow,1.2f);
        }
        model.effect(VirusModel.FX_SHIELD,model.shipX,model.shipY,170,.68f,0xff69faff);
        model.effect(VirusModel.FX_RING,model.shipX,model.shipY,340,.83f,0xff66f6c6);
        model.explode(model.shipX,model.shipY,0xff8effec,68);model.shieldSerial++;
        return true;
    }
    boolean settle(){
        if(settled||(model.state!=VirusModel.WON&&model.state!=VirusModel.LOST))return false;
        settled=true;boolean win=model.state==VirusModel.WON;
        baseGold=Math.max(model.settleReward(win),win?0:20);return true;
    }
    int stars(){return !settled||model.state!=VirusModel.WON?0:rescued?1:model.shieldSerial==0?3:2;}
    int reward(){return baseGold;}
    String supportProgress(){
        return "波次支援 "+model.relay.success+(model.mode==VirusBalance.ENDLESS?" 次":" / "+model.supportWaveCount());
    }
    boolean claim(int choice,VirusProfile profile){
        if(!settled||claimed||model.state!=VirusModel.WON)return false;
        if(choice==POWER&&profile.power<VirusBalance.MAX_UPGRADE)profile.power++;
        else if(choice==RATE&&profile.rate<VirusBalance.MAX_UPGRADE)profile.rate++;
        else if(choice==GOLD&&profile.coins<Integer.MAX_VALUE)profile.coins=VirusProfile.add(profile.coins,baseGold);
        else return false;
        claimed=true;return true;
    }
}
