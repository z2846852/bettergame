package com.z2846852.better;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/** Independent campaign; progress and currency committed together per completed attempt. */
public final class VirusActivity extends Activity {
    private SharedPreferences prefs;
    private VirusView game;
    private TextView summary;
    private Button start,powerBtn,rateBtn,sideBtn,sideUp;
    private int level,bank,power,rate,side,sideLevel,best;
    private boolean playing=false,paused=false;
    private static final String[] WEAPONS={"无副武器","散射炮","追踪导弹","贯穿激光"};
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        prefs=getSharedPreferences("virus_campaign_v1",MODE_PRIVATE);
        level=Math.max(1,Math.min(10000,prefs.getInt("level",1)));bank=Math.max(0,prefs.getInt("coins",0));
        power=Math.max(1,Math.min(1000,prefs.getInt("power",1)));rate=Math.max(1,Math.min(30,prefs.getInt("rate",1)));
        side=Math.max(0,Math.min(3,prefs.getInt("side",0)));sideLevel=Math.max(1,Math.min(1000,prefs.getInt("sideLevel",1)));best=prefs.getInt("best",0);
        if(level<VirusModel.unlock(side))side=0;
        getWindow().setStatusBarColor(0xFF080D1D);getWindow().setNavigationBarColor(0xFF080D1D);
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(0xFF080D1D);setContentView(root);
        LinearLayout top=row(root);Button back=button(top,"‹");back.setOnClickListener(v->onBackPressed());
        summary=Ui.text(this,"",13,Color.WHITE);summary.setGravity(Gravity.CENTER);top.addView(summary,new LinearLayout.LayoutParams(0,-1,3));
        Button settings=button(top,"设置");settings.setOnClickListener(v->settings());
        game=new VirusView(this,this::finished);game.setHaptics(prefs.getBoolean("haptics",true));root.addView(game,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout upgrades=row(root);powerBtn=button(upgrades,"");rateBtn=button(upgrades,"");
        powerBtn.setOnClickListener(v->upgrade(0));rateBtn.setOnClickListener(v->upgrade(1));
        LinearLayout secondary=row(root);sideBtn=button(secondary,"");sideUp=button(secondary,"");sideBtn.setOnClickListener(v->chooseSide());sideUp.setOnClickListener(v->upgrade(2));
        LinearLayout controls=row(root);start=button(controls,"开始");start.setOnClickListener(v->startOrPause());
        refresh();
    }
    private LinearLayout row(LinearLayout parent){LinearLayout row=new LinearLayout(this);row.setGravity(Gravity.CENTER_VERTICAL);row.setPadding(Ui.dp(this,5),0,Ui.dp(this,5),0);parent.addView(row,new LinearLayout.LayoutParams(-1,Ui.dp(this,45)));return row;}
    private Button button(LinearLayout row,String title){Button b=Ui.button(this,title,0xFF253C55);b.setTextSize(12);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-1,1);lp.setMargins(3,2,3,2);row.addView(b,lp);return b;}
    private boolean save(){return prefs.edit().putInt("level",level).putInt("coins",bank).putInt("power",power).putInt("rate",rate).putInt("side",side).putInt("sideLevel",sideLevel).putInt("best",best).commit();}
    private void refresh(){
        summary.setText("第 "+level+" 关  ·  金币 "+bank+"\n最高分 "+best);
        powerBtn.setText("火力 Lv."+power+" · "+(power>=1000?"满级":VirusModel.cost(power)));
        rateBtn.setText("射速 Lv."+rate+" · "+(rate>=30?"满级":VirusModel.cost(rate)));
        sideBtn.setText(WEAPONS[side]+" ▾");
        sideUp.setText("副炮 Lv."+sideLevel+" · "+(sideLevel>=1000?"满级":VirusModel.cost(sideLevel)));
        powerBtn.setEnabled(!playing&&power<1000&&bank>=VirusModel.cost(power));
        rateBtn.setEnabled(!playing&&rate<30&&bank>=VirusModel.cost(rate));
        sideBtn.setEnabled(!playing);
        sideUp.setEnabled(!playing&&side!=0&&sideLevel<1000&&bank>=VirusModel.cost(sideLevel));
        start.setText(playing?(paused?"继续":"暂停"):"开始第 "+level+" 关");
    }
    private void upgrade(int type){
        if(playing)return;
        int value=type==0?power:type==1?rate:sideLevel,cost=VirusModel.cost(value);
        if(bank<cost||value>=(type==1?30:1000)||type==2&&side==0)return;
        bank-=cost;if(type==0)power++;else if(type==1)rate++;else sideLevel++;
        if(!save()){bank+=cost;if(type==0)power--;else if(type==1)rate--;else sideLevel--;Toast.makeText(this,"存档失败",Toast.LENGTH_SHORT).show();}
        refresh();
    }
    private void chooseSide(){
        if(playing)return;
        String[] items=WEAPONS.clone();for(int i=1;i<4;i++)if(level<VirusModel.unlock(i))items[i]+="（第 "+VirusModel.unlock(i)+" 关解锁）";
        new AlertDialog.Builder(this).setTitle("选择副武器").setSingleChoiceItems(items,side,(d,i)->{
            if(level<VirusModel.unlock(i)){Toast.makeText(this,"尚未解锁",Toast.LENGTH_SHORT).show();return;}
            int old=side;side=i;if(!save())side=old;refresh();d.dismiss();
        }).setNegativeButton("关闭",null).show();
    }
    private void startOrPause(){
        if(!playing){playing=true;paused=false;game.start(level,power,rate,side,sideLevel);}
        else{paused=!paused;game.suspend(paused);}
        refresh();
    }
    private void finished(boolean win,int reward,int score){
        if(!playing||isFinishing()||isDestroyed())return;
        playing=false;paused=false;game.suspend(true);
        int oldBank=bank,oldLevel=level,oldBest=best;
        bank=(int)Math.min(Integer.MAX_VALUE,(long)bank+reward);best=Math.max(best,score);
        if(win)level=Math.min(10000,level+1);
        if(!save()){bank=oldBank;level=oldLevel;best=oldBest;Toast.makeText(this,"存档失败，本局奖励未保存",Toast.LENGTH_LONG).show();}
        refresh();
        new AlertDialog.Builder(this).setTitle(win?"通关成功":"挑战失败").setMessage("获得金币 "+reward+" · 积分 "+score+"\n可升级武器后继续。失败可直接重试，无广告。")
            .setPositiveButton(win?"下一关":"再试一次",(d,w)->{if(!playing)startOrPause();}).setNegativeButton("升级武器",null).show();
    }
    private void settings(){
        if(playing&&!paused){paused=true;game.suspend(true);refresh();}
        boolean current=prefs.getBoolean("haptics",true);
        new AlertDialog.Builder(this).setTitle("游戏设置").setMultiChoiceItems(new String[]{"击破振动"},new boolean[]{current},(d,i,checked)->{prefs.edit().putBoolean("haptics",checked).apply();game.setHaptics(checked);})
            .setPositiveButton("关闭",null).show();
    }
    @Override protected void onPause(){if(playing){paused=true;game.suspend(true);refresh();}super.onPause();}
    @Override public void onBackPressed(){
        if(!playing){finish();return;}
        paused=true;game.suspend(true);refresh();
        new AlertDialog.Builder(this).setTitle("退出本局？").setMessage("已完成关卡和武器升级保留，本局未结算金币不保存。")
            .setPositiveButton("退出",(d,w)->finish()).setNegativeButton("继续",(d,w)->{paused=false;game.suspend(false);refresh();}).show();
    }
}
