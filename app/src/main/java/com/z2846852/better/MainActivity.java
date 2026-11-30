package com.z2846852.better;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** One entrypoint for four independent gameplay/graphics capability demos. */
public final class MainActivity extends Activity {
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().setStatusBarColor(0xFF091522);
        getWindow().setNavigationBarColor(0xFF091522);
        ScrollView scroll=new ScrollView(this);
        scroll.setFillViewport(true);scroll.setBackgroundColor(0xFF091522);
        setContentView(scroll);
        LinearLayout root=new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(Ui.dp(this,19),Ui.dp(this,28),Ui.dp(this,19),Ui.dp(this,30));
        scroll.addView(root);
        TextView tag=Ui.text(this,"离线小游戏合集",11,0xFF53E1CE);
        tag.setTypeface(null,1);root.addView(tag);
        TextView title=Ui.text(this,"Game",34,Color.WHITE);
        title.setTypeface(null,1);
        LinearLayout.LayoutParams tl=new LinearLayout.LayoutParams(-1,-2);
        tl.topMargin=Ui.dp(this,10);root.addView(title,tl);
        TextView lead=Ui.text(this,"单人游戏 · 无广告 · 不需要联网游玩",14,0xFFABC0CE);
        lead.setLineSpacing(Ui.dp(this,4),1f);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);
        lp.topMargin=Ui.dp(this,14);lp.bottomMargin=Ui.dp(this,18);root.addView(lead,lp);
        Button update=Ui.button(this,"检查更新",0xFF254D61);
        root.addView(update,new LinearLayout.LayoutParams(-1,Ui.dp(this,44)));
        UpdateManager updater=new UpdateManager(this);
        update.setOnClickListener(v->updater.menu());
        header(root,"最新游戏");
        card(root,"数字弹幕 · 闯关升级","病毒大作战","双副武器构筑、150关、Boss、无尽挑战、装备核心与离线模拟商城。","virus",0xFFFF9C70);
        header(root,"休闲小游戏");
        card(root,"益智 · 街机 · 闯关","48 款离线小游戏","倒水排序、停车华容道、宝石三消、合成水果、螺旋跳跃、切水果等。","webgames",0xFF53E1CE);
        header(root,"原有游戏 · 二维");
        card(root,"物理游戏 01","1024 · 倾斜合成球","点击或长按连续投球；可多选无数字障碍与固定六球架；倾斜手机改变横向重力。","physics",0xFF42CDB3);
        card(root,"弹幕射击 02","雷电 · 弹幕射击","快节奏密集敌机与弹幕、受击爆炸、每五波首领、攻击升级与血量显示。","arcade",0xFF4FA6F5);
        header(root,"三维 · 图形加速");
        card(root,"迷宫探索 03","后室 · 广角逃脱","第三人称广角镜头自动避墙；双摇杆控制角色，含地图、位置标识与方向微调。","maze",0xFFDD9FF3);
        card(root,"宇宙沙盒 04","无垠宇宙 · 深入探索","连续缩放与层间渐进过渡；拖动、选中与收藏星体，支持返回收藏天体。","orbit",0xFFF6BF78);
        TextView foot=Ui.text(this,"说明：OpenGL ES 需要设备图形驱动支持。此 App 是可交互的技术样例，不代表完成商业游戏引擎、物理仿真或工业控制。",12,0xFF7996A8);
        foot.setLineSpacing(Ui.dp(this,3),1f);
        LinearLayout.LayoutParams fp=new LinearLayout.LayoutParams(-1,-2);
        fp.topMargin=Ui.dp(this,20);root.addView(foot,fp);
    }
    private void header(LinearLayout parent,String text){
        TextView t=Ui.text(this,text,12,0xFF88A5B9);t.setTypeface(null,1);
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);
        p.topMargin=Ui.dp(this,17);p.bottomMargin=Ui.dp(this,8);parent.addView(t,p);
    }
    private void card(LinearLayout root,String eyebrow,String name,String description,String mode,int accent){
        LinearLayout item=new LinearLayout(this);item.setOrientation(LinearLayout.VERTICAL);
        item.setPadding(Ui.dp(this,16),Ui.dp(this,14),Ui.dp(this,16),Ui.dp(this,14));
        item.setBackground(Ui.stroke(0xFF13283A,0xFF385369,16,this));
        LinearLayout.LayoutParams ip=new LinearLayout.LayoutParams(-1,-2);
        ip.bottomMargin=Ui.dp(this,10);root.addView(item,ip);
        TextView small=Ui.text(this,eyebrow,11,accent);small.setTypeface(null,1);item.addView(small);
        TextView title=Ui.text(this,name,21,Color.WHITE);title.setTypeface(null,1);
        LinearLayout.LayoutParams tp=new LinearLayout.LayoutParams(-1,-2);tp.topMargin=Ui.dp(this,5);item.addView(title,tp);
        TextView desc=Ui.text(this,description,13,0xFFC0D2DC);
        desc.setLineSpacing(Ui.dp(this,3),1f);
        LinearLayout.LayoutParams dp=new LinearLayout.LayoutParams(-1,-2);
        dp.topMargin=Ui.dp(this,6);dp.bottomMargin=Ui.dp(this,12);item.addView(desc,dp);
        Button go=Ui.button(this,"▶ 开始体验",0xFF254D61);
        item.addView(go,new LinearLayout.LayoutParams(-1,Ui.dp(this,42)));
        go.setOnClickListener(v->open(mode));
        item.setOnClickListener(v->open(mode));
    }
    private void open(String mode){
        Intent i=new Intent(this,mode.equals("virus")?VirusActivity.class:mode.equals("webgames")?WebGamesActivity.class:DemoActivity.class);
        i.putExtra("mode",mode);startActivity(i);
    }
}
