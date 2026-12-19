package com.z2846852.better;

/** Per-run offline escape expedition on a deterministic layout. Choose any two of three stations. */
final class MazeExpedition {
    static final int FLOOR_COUNT=3, REQUIRED=2;
    static final int NO_EVENT=0, RELAY=1, OPEN=2, LOCKED=3, EXIT=4;
    private static final long[] SEEDS={4157L, 23171L, 80447L};
    final int floor;
    final boolean[][] walls;
    final int[] cols=new int[3], rows=new int[3];
    private volatile int mask;
    private volatile boolean escaped;
    private boolean atExit;
    float runSeconds;

    MazeExpedition(int floor) {
        this.floor=Math.max(0,Math.min(FLOOR_COUNT-1,floor));
        walls=MazeModel.create(SEEDS[this.floor]);
        int size=MazeModel.SIZE, total=size*size;
        int[] distance=new int[total], queue=new int[total];
        java.util.Arrays.fill(distance,-1);
        int head=0,tail=0;queue[tail++]=1+size;distance[1+size]=0;
        while(head<tail){
            int pos=queue[head++],x=pos%size,y=pos/size;
            for(int k=0;k<4;k++){
                int xx=x+(k==0?1:k==1?-1:0),yy=y+(k==2?1:k==3?-1:0);
                if(MazeModel.wall(walls,xx,yy))continue;
                int target=yy*size+xx;
                if(distance[target]!=-1)continue;
                distance[target]=distance[pos]+1;queue[tail++]=target;
            }
        }
        // Put stations at three separated points along the reachable corridors.
        // Prefer leaves where passing by the same branch happens deliberately.
        int max=0;
        for(int steps:distance)max=Math.max(max,steps);
        for(int i=0;i<3;i++){
            int target=(i+1)*max/4+2,best=Integer.MIN_VALUE, idx=-1;
            for(int k=0;k<tail;k++){
                int p=queue[k],x=p%size,y=p/size,steps=distance[p];
                if(steps<4 || MazeModel.reachedExit(x+.5,y+.5))continue;
                int spread=999;
                for(int j=0;j<i;j++)spread=Math.min(spread,Math.abs(x-cols[j])+Math.abs(y-rows[j]));
                if(spread<3)continue;
                int neighbors=0;
                if(!MazeModel.wall(walls,x-1,y))neighbors++;
                if(!MazeModel.wall(walls,x+1,y))neighbors++;
                if(!MazeModel.wall(walls,x,y-1))neighbors++;
                if(!MazeModel.wall(walls,x,y+1))neighbors++;
                int score=-3*Math.abs(target-steps)+(neighbors==1?10:0)+Math.min(11,spread);
                if(score>best){best=score;idx=p;}
            }
            if(idx<0)throw new IllegalStateException("maze route lacks separated stations");
            cols[i]=idx%size;rows[i]=idx/size;
        }
    }
    int powered(){return Integer.bitCount(mask);}
    boolean has(int i){return (mask & 1<<i)!=0;}
    boolean open(){return powered()>=REQUIRED;}
    boolean escaped(){return escaped;}
    int step(float x,float y,float dt){
        if(escaped)return NO_EVENT;
        if(dt>0)runSeconds+=Math.min(dt,.05f);
        int col=(int)Math.floor(x),row=(int)Math.floor(y);
        for(int i=0;i<3;i++){
            if(open()||has(i)||cols[i]!=col||rows[i]!=row)continue;
            mask|=1<<i;
            return open()?OPEN:RELAY;
        }
        if(MazeModel.reachedExit(x,y)){
            if(open()){escaped=true;return EXIT;}
            if(!atExit){atExit=true;return LOCKED;}
        }else atExit=false;
        return NO_EVENT;
    }
}
