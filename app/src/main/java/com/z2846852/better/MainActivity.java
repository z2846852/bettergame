package com.z2846852.better;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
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
        ImageView ship=new ImageView(this);ship.setImageBitmap(VirusArt.shipPreview(this,0,true));ship.setScaleType(ImageView.ScaleType.FIT_CENTER);ship.setContentDescription("战机");head.addView(ship,new LinearLayout.LayoutParams(dp(80),dp(80)));hero.addView(head);
        Button play=Ui.button(this,"进入航线  ›",Ui.ACCENT);Ui.primary(play);LinearLayout.LayoutParams action=new LinearLayout.LayoutParams(-1,dp(50));action.topMargin=dp(12);hero.addView(play,action);play.setOnClickListener(v->open("virus"));
        header(root,"全新独立游戏");
        card(root,"神仙打架 · 西游封神","抽卡集卡 · 6 人自动战场 · 多线推图","shenxian",R.drawable.shenxian_icon,0xFFE8B650);
        card(root,"圈地 · CLAIM","60 秒实时圈地 · 光带闭合占格 · 三档对手","virus3",R.drawable.claim_icon,0xFF4FE3D2);
        card(root,"消灭病毒2 · 裂隙","六波肉鸽远征 · 进化配方与岔路 · GM 试验场","virus2",R.drawable.virus2_icon,0xFF70FFC1);
        header(root,"实用工具");
        card(root,"模拟定位 · 开发测试","地图选点 · 前台测试","location_test",R.drawable.game_kit_compass,0xFF78E6EA);
        header(root,"游戏库");
        card(root,"脉冲幻兽 · 数码宝贝","抽卡合成 · 五人编队 · 30 关自动战斗","puzzle_pulse",R.drawable.pulse_cards,0xFFC8A5FF);
        card(root,"48 款离线小游戏","分类筛选 · 换个口味 · 触控说明","webgames",R.drawable.game_kit_library,0xFF78E6EA);
        card(root,"停车场挑战","100 关 · 星标救援 · 找到真实挡路车","puzzle_parking",R.drawable.game_kit_navigation,0xFFFFD477);
        card(root,"蚂蚁搬家","1,200 关 · 路线侦察 · 一次队伍召回","puzzle_ants",R.drawable.game_kit_boxes,0xFFF1A88E);
        card(root,"推箱子挑战","三份仓库委托 · 滑动推箱 · 可撤销","puzzle_shove",R.drawable.game_kit_boxes,0xFF84DEA7);
        card(root,"1024 · 倾斜合成球","定序试炼 · 交换球序 · 保留经典模式","physics",R.drawable.game_kit_boxes,0xFF84DEA7);
        card(root,"雷电 · 弹幕射击","预警走位 · 躲避加速 · 脉冲打断","arcade",R.drawable.game_kit_navigation,0xFF89B9FF);
        header(root,"三维探索");
        card(root,"后室 · 广角逃脱","三层远征 · 任选两台继电器开门","maze",R.drawable.game_kit_compass,0xFFC9AEF8);
        card(root,"无垠宇宙","跨层测绘 · 自由漫游 · 保留星体收藏","orbit",R.drawable.game_kit_orbit,0xFFFFD477);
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
    private void open(String mode){Intent i=new Intent(this,mode.equals("shenxian")?SXActivity.class:mode.equals("v4")?V4Activity.class:mode.equals("virus3")?Virus3Activity.class:mode.equals("virus2")?Virus2Activity.class:mode.equals("location_test")?LocationTestActivity.class:mode.equals("virus")?VirusActivity.class:(mode.equals("webgames")||mode.startsWith("puzzle_"))?WebGamesActivity.class:DemoActivity.class);i.putExtra("mode",mode);startActivity(i);}
}
