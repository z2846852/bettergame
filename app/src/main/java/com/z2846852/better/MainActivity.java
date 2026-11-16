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
        TextView lead=Ui.text(this,"4 个可交互 Demo：2D 物理、2D 躲避射击、OpenGL ES 3D 迷宫和 3D 几何场景。所有代码原生 Java，无外部游戏引擎。",14,0xFFABC0CE);
        lead.setLineSpacing(Ui.dp(this,4),1f);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);
        lp.topMargin=Ui.dp(this,14);lp.bottomMargin=Ui.dp(this,18);root.addView(lead,lp);
        header(root,"2D · CANVAS");
        card(root,"PHYSICS 01","弹球物理沙盒","拖拽发射弹球、重力、弹性碰撞、球体相互碰撞与边界反弹。","physics",0xFF42CDB3);
        card(root,"ARCADE 02","星际闪避","左右移动飞船，自动射击落下的陨石，躲避碰撞、累计得分。","arcade",0xFF4FA6F5);
        header(root,"3D · OPENGL ES 2.0");
        card(root,"FIRST PERSON 03","迷宫探索","真正的透视矩阵、深度测试、墙体碰撞；按键移动，手势环顾，寻找出口。","maze",0xFFDD9FF3);
        card(root,"RENDER LAB 04","立方体星系","真实 3D 网格、逐顶点法线光照、深度遮挡；拖动旋转视角、双指缩放、增减物体。","orbit",0xFFF6BF78);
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
