package com.z2846852.better;

/** Survey identities use real selectable stars and stable shells, never timers or a network gate. */
final class UniverseSurvey {
    private static final long[] LAYERS={0,1,-1,2,0,-2,1,-1,2,-1,1,0};
    private static final String[] SIGNS={"长标","双标","三标"};
    static final int MAX_COMPLETED=999999;
    private volatile int completed;

    UniverseSurvey(int completed){this.completed=Math.max(0,Math.min(MAX_COMPLETED,completed));}
    int completed(){return completed;}
    long layer(){return layer(completed);}
    static long layer(int n){return LAYERS[n%LAYERS.length];}
    static int signature(int n){return (n/3+n%3)%3;}
    static boolean eligible(int task,long shell,int index){
        return task>=0 && shell==layer(task) && index>=0 && index<18 && index%3==signature(task);
    }
    boolean record(long shell,int index){
        int task=completed;
        if(task>=MAX_COMPLETED || !eligible(task,shell,index))return false;
        completed=task+1;
        return true;
    }
    String taskText(){
        int task=completed;
        if(task>=MAX_COMPLETED)return "测绘已全部登记";
        return "测绘 "+(task/3+1)+"-"+(task%3+1)+" · 第 "+layer(task)+" 层 "+SIGNS[signature(task)];
    }
}
