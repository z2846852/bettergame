package com.z2846852.better;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Compact, accessible game library. One tap to launch each game. */
public final class MainActivity extends Activity {
    private int dp(float v){return Ui.dp(this,v);}
    private LinearLayout column(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);return l;}
    private TextView text(String s,int size,int color,boolean bold){TextView t=Ui.text(this,s,size,color);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);getWindow().setStatusBarColor(Ui.BG);getWindow().setNavigationBarColor(Ui.BG);
        LinearLayout shell=column();shell.setBackgroundColor(Ui.BG);setContentView(shell);
        LinearLayout top=new LinearLayout(this);top.setGravity(Gravity.CENTER_VERTICAL);top.setPadding(dp(16),dp(10),dp(12),dp(8));
        LinearLayout title=column();title.addView(text("Better Game",26,Ui.INK,true));title.addView(text("离线街机  /  游戏库",12,Ui.MUTED,false));title.addView(text(VersionHistory.label(this),11,Ui.MUTED,false));top.addView(title,new LinearLayout.LayoutParams(0,-2,1));
        Button update=Ui.button(this,"检查更新",Ui.PANEL);top.addView(update,new LinearLayout.LayoutParams(dp(96),dp(48)));
        UpdateManager updater=new UpdateManager(this);update.setOnClickListener(v->updater.menu());shell.addView(top);
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);shell.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout root=column();root.setPadding(dp(16),dp(4),dp(16),dp(20));scroll.addView(root);
        LinearLayout hero=column();hero.setPadding(dp(16),dp(14),dp(16),dp(14));hero.setBackground(Ui.gradient(this,0xFF2A2850,0xFF112A3A,0xFF555B83,19));root.addView(hero);
        LinearLayout head=new LinearLayout(this);head.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout words=column();words.addView(text("精选  /  竖屏街机",11,Ui.ACCENT,true));words.addView(text("病毒大作战",25,Ui.INK,true));words.addView(text("150 关 · 双副武器 · 无尽挑战",13,Ui.MUTED,false));
        head.addView(words,new LinearLayout.LayoutParams(0,-2,1));
        ImageView ship=new ImageView(this);ship.setImageBitmap(VirusArt.shipPreview(this,VirusArt.ARES,true));ship.setScaleType(ImageView.ScaleType.FIT_CENTER);ship.setContentDescription("战机");head.addView(ship,new LinearLayout.LayoutParams(dp(80),dp(80)));hero.addView(head);
        Button play=Ui.button(this,"进入工坊  ›",Ui.ACCENT);Ui.primary(play);LinearLayout.LayoutParams action=new LinearLayout.LayoutParams(-1,dp(50));action.topMargin=dp(12);hero.addView(play,action);play.setOnClickListener(v->open("virus"));
        header(root,"游戏库");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && BetterFeatureUsage.available()) {
            Button usage = Ui.button(this, "功能使用统计", Ui.PANEL);
            root.addView(usage, new LinearLayout.LayoutParams(-1, dp(48)));
            usage.setOnClickListener(v -> BetterFeatureUsage.show(this));
        }
        card(root,"48 款离线小游戏","益智、消除、排序、休闲街机","webgames",R.drawable.game_kit_library,0xFF78E6EA);
        card(root,"停车场挑战","100 关 · 所有车开走才过关","puzzle_parking",R.drawable.game_kit_navigation,0xFFFFD477);
        card(root,"蚂蚁搬家","1,200 关 · 五个出发格 · 同色搬运","puzzle_ants",R.drawable.game_kit_boxes,0xFFF1A88E);
        card(root,"推箱子挑战","滑动搬箱 · 随机关卡 · 可撤销","puzzle_shove",R.drawable.game_kit_boxes,0xFF84DEA7);
        card(root,"1024 · 倾斜合成球","连续投球 · 障碍挑战","physics",R.drawable.game_kit_boxes,0xFF84DEA7);
        card(root,"雷电 · 弹幕射击","火力升级 · 首领 · 连击","arcade",R.drawable.game_kit_navigation,0xFF89B9FF);
        header(root,"三维探索");
        card(root,"后室 · 广角逃脱","双摇杆 · 迷宫 · 地图","maze",R.drawable.game_kit_compass,0xFFC9AEF8);
        card(root,"无垠宇宙","缩放 · 漫游 · 星体收藏","orbit",R.drawable.game_kit_orbit,0xFFFFD477);
    }
    @Override protected void onStart() {
        super.onStart();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) BetterFeatureUsage.onOpen(this);
    }

    private void header(LinearLayout parent,String value){TextView t=text(value,14,Ui.MUTED,true);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.topMargin=dp(18);p.bottomMargin=dp(8);parent.addView(t,p);}
    private void card(LinearLayout root,String name,String description,String mode,int icon,int accent){
        LinearLayout item=new LinearLayout(this);item.setGravity(Gravity.CENTER_VERTICAL);item.setPadding(dp(12),dp(10),dp(12),dp(10));
        item.setBackground(Ui.ripple(this,Ui.PANEL,Ui.LINE,13));item.setMinimumHeight(dp(72));item.setFocusable(true);item.setClickable(true);
        ImageView glyph=new ImageView(this);glyph.setImageResource(icon);glyph.setColorFilter(accent);glyph.setScaleType(ImageView.ScaleType.FIT_CENTER);glyph.setPadding(dp(10),dp(10),dp(10),dp(10));glyph.setBackground(Ui.bg(0xFF202B43,10,this));glyph.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO);item.addView(glyph,new LinearLayout.LayoutParams(dp(44),dp(44)));
        LinearLayout info=column();info.setPadding(dp(12),0,dp(6),0);info.addView(text(name,17,Ui.INK,true));info.addView(text(description,12,Ui.MUTED,false));item.addView(info,new LinearLayout.LayoutParams(0,-2,1));
        TextView arrow=text("›",24,Ui.MUTED,false);item.addView(arrow);item.setContentDescription(name+"，"+description);item.setOnClickListener(v->open(mode));
        LinearLayout.LayoutParams ip=new LinearLayout.LayoutParams(-1,-2);ip.bottomMargin=dp(6);root.addView(item,ip);
    }
    private void open(String mode){Intent i=new Intent(this,mode.equals("virus")?VirusActivity.class:(mode.equals("webgames")||mode.startsWith("puzzle_"))?WebGamesActivity.class:DemoActivity.class);i.putExtra("mode",mode);startActivity(i);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) BetterFeatureUsage.recordMode(this, mode);
    }
}
