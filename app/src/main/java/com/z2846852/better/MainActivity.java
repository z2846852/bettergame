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
        TextView tag=Ui.text(this,"EXPERIMENTAL · ANDROID GAME LAB",11,0xFF53E1CE);
        tag.setTypeface(null,1);root.addView(tag);
        TextView title=Ui.text(this,"Better\n游戏实验室",34,Color.WHITE);
        title.setTypeface(null,1);
        LinearLayout.LayoutParams tl=new LinearLayout.LayoutParams(-1,-2);
        tl.topMargin=Ui.dp(this,10);root.addView(title,tl);
        TextView lead=Ui.text(this,"4 款可玩的独立作品：传感器合成球、弹幕射击、双摇杆后室逃脱、无垠宇宙缩放。原生 Java + OpenGL ES 2.0。",14,0xFFABC0CE);
        lead.setLineSpacing(Ui.dp(this,4),1f);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);
        lp.topMargin=Ui.dp(this,14);lp.bottomMargin=Ui.dp(this,18);root.addView(lead,lp);
        header(root,"2D · CANVAS");
        card(root,"PHYSICS 01","1024 · 陀螺合成球","左右倾斜手机控制横向重力；相同数值碰撞升级，叠满危险线结算最终分数。","physics",0xFF42CDB3);
        card(root,"ARCADE 02","雷电 · 弹幕射击","可见敌人血条、命中数字、敌方子弹、五波 Boss、攻击强化与玩家血量。","arcade",0xFF4FA6F5);
        header(root,"3D · OPENGL ES 2.0");
        card(root,"BACKROOMS 03","后室 · Liminal Escape","昏黄壁纸与日光灯迷宫、原创程序合成环境音乐；左右双摇杆和陀螺仪微调。","maze",0xFFDD9FF3);
        card(root,"COSMIC SANDBOX 04","无垠宇宙 · Infinite Dive","在连续双指缩放中穿越程序化层级宇宙；真实 GPU 球体、光照和对数尺度错觉。","orbit",0xFFF6BF78);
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
        Button go=Ui.button(this,"▶ 进入 Demo",0xFF254D61);
        item.addView(go,new LinearLayout.LayoutParams(-1,Ui.dp(this,42)));
        go.setOnClickListener(v->open(mode));
        item.setOnClickListener(v->open(mode));
    }
    private void open(String mode){
        Intent i=new Intent(this,DemoActivity.class);
        i.putExtra("mode",mode);startActivity(i);
    }
}
