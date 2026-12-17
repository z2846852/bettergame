package com.z2846852.better;

/** Pattern ids rotate every five stages. Each pattern telegraphs before acting. */
final class VirusBoss {
    static final String[] NAMES={"冲锋者","铁壁","母巢","分裂王","瘟疫环","重力核","再生体","镜像领主"};
    static final int[] COLORS={0xFFFF795C,0xFF84CFFF,0xFFCF83FF,0xFFFFCE65,0xFF91E78D,0xFFB3A1FF,0xFF52E5C7,0xFFFF81BC};
    static final String[] HINTS={"锁定飞船后直线冲锋","蓄力后获得可击破护盾","周期召唤小病毒","定向四散弹，死亡分裂","扩张毒圈，远离中心","聚集病毒并拖曳飞船","有限次数回复血量","释放镜像分身与交叉弹"};
    static final String[] TIPS={
        "红线锁定后横移，避开冲锋","破盾后集中爆发，别等回盾","压制母巢，再清召唤物","横移穿过扇形弹，留技能清场",
        "毒圈会扩大，及时脱离","逆着牵引拖动，远离引力核","趁回复间隙，集中火力反击","留意分身，穿过十字弹的空隙"
    };
    static int kind(int stage){return Math.floorMod(stage/5-1,8);}
    static float interval(int kind,boolean enraged){return (new float[]{5,7,6,5,6,7,8,6}[kind])*(enraged?.72f:1);}
    static int healthMult(int kind){return new int[]{48,48,39,32,48,44,42,44}[kind];}
}
