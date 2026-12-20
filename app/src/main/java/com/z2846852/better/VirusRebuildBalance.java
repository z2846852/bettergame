package com.z2846852.better;

/** Tactical-scale firing curves: display/unit bands do not multiply enemy durability or your damage ratios. */
final class VirusRebuildBalance {
    static int main(int rank){return 5+(clampRank(rank)-1)*4/10;}
    static int side(int rank){return 5+(clampRank(rank)-1)*3/10;}
    static float cadence(int rank){return 4.25f+.032f*(clampRank(rank)-1);}
    static int lanes(int rank){return rank>=65?7:rank>=22?5:3;}
    static float cooldown(int side,boolean second){
        if(side==VirusModel.LASER)return second?1.28f:1.15f;
        if(side==VirusModel.MISSILE)return second?1.25f:1.08f;
        return second?1.20f:.91f;
    }
    private static int clampRank(int rank){return VirusBalance.limit(rank,1,VirusBalance.MAX_UPGRADE);}
    private VirusRebuildBalance(){}
}
