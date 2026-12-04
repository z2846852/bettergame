package com.z2846852.better;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.widget.ImageView;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.ScrollView;
import android.widget.Toast;
import java.util.Random;

public final class VirusActivity extends Activity {
    private VirusProfile data;
    private VirusView game; private VirusAudio audio;
    private LinearLayout root,menu,combat,skillRow;
    private TextView summary,combatTitle;
    private Button start,pause;
    private boolean playing,paused,sandbox;
    private int mode,selectedStage;
    private final Random random=new Random();
    private Button[] skills;
    private int dp(float n){return Ui.dp(this,n);}
    private LinearLayout panel(LinearLayout parent){LinearLayout c=col();c.setBackground(Ui.stroke(Ui.PANEL,Ui.LINE,16,this));c.setPadding(dp(10),dp(8),dp(10),dp(8));LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.setMargins(dp(12),dp(4),dp(12),dp(4));parent.addView(c,lp);return c;}
    private TextView text(String s,int size,int color,boolean bold){TextView t=Ui.text(this,s,size,color);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
    private void section(LinearLayout parent,String title){
        TextView t=text(title,14,Ui.ACCENT,true);t.setPadding(dp(6),dp(10),dp(6),dp(5));parent.addView(t);
    }
    private void wallet(LinearLayout parent,String name,int amount,int color){LinearLayout c=col();c.setBackground(Ui.stroke(0xFF10192D,0xFF30425B,10,this));c.setGravity(Gravity.CENTER);c.addView(text(name,11,Ui.MUTED,false));TextView n=text(Integer.toString(amount),18,color,true);n.setMaxLines(1);n.setAutoSizeTextTypeUniformWithConfiguration(11,18,1,android.util.TypedValue.COMPLEX_UNIT_SP);c.addView(n,new LinearLayout.LayoutParams(-1,-2));n.setGravity(Gravity.CENTER);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,dp(56),1);lp.setMargins(dp(3),0,dp(3),0);parent.addView(c,lp);}
    private void refreshSkills(){if(skills==null||game==null)return;for(Button b:skills)b.setEnabled(playing&&!paused&&game.model.skillCharges>0);}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        sandbox=state!=null&&state.getBoolean("sandbox");
        load();audio=new VirusAudio(this);applyAudio();getWindow().setStatusBarColor(Ui.BG);getWindow().setNavigationBarColor(Ui.BG);
        showMenu();
    }
    private void applyAudio(){if(audio!=null)audio.configure(data.prefs.getBoolean("sound",true),data.prefs.getInt("soundVolume",75));}
    private void load(){data=new VirusProfile(getSharedPreferences(sandbox?"virus_sandbox_v2":"virus_campaign_v1",MODE_PRIVATE),sandbox);selectedStage=data.stage;}
    private void save(){if(!data.save()){toast("存档写入失败，已重新读取");load();}}
    private void toast(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
    private LinearLayout col(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setBackgroundColor(Ui.BG);return l;}
    private LinearLayout row(LinearLayout parent){LinearLayout r=new LinearLayout(this);r.setGravity(Gravity.CENTER_VERTICAL);r.setPadding(dp(2),0,dp(2),0);parent.addView(r,new LinearLayout.LayoutParams(-1,dp(54)));return r;}
    private Button btn(LinearLayout row,String title,Runnable action){Button b=Ui.button(this,title,Ui.PANEL);b.setTextSize(13);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-1,1);lp.setMargins(dp(3),dp(3),dp(3),dp(3));row.addView(b,lp);b.setOnClickListener(v->{if(audio!=null)audio.play(VirusAudio.CLICK);action.run();});return b;}
    private void label(LinearLayout parent,String title,int size,int color){TextView t=Ui.text(this,title,size,color);t.setPadding(dp(8),dp(6),dp(8),dp(4));if(size>=18)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);parent.addView(t);}
    private void showMenu(){
        if(game!=null){game.suspend(true);game.release();game=null;}
        playing=paused=false;skills=null;root=col();setContentView(root);
        LinearLayout top=row(root);Ui.chrome(top);btn(top,"‹ 大厅",this::finish);
        TextView title=text("病毒大作战 · 工坊",16,Ui.INK,true);title.setGravity(Gravity.CENTER);top.addView(title,new LinearLayout.LayoutParams(0,-1,2));
        btn(top,"设置",this::settings);
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));menu=col();scroll.addView(menu);
        LinearLayout resources=panel(menu);LinearLayout walletRow=new LinearLayout(this);resources.addView(walletRow);
        wallet(walletRow,"金币",data.coins,Ui.GOLD);wallet(walletRow,"晶体",data.crystals,Ui.ACCENT);wallet(walletRow,"核心",data.cores,0xFFC6AEF8);
        LinearLayout mission=panel(menu);mission.setBackground(Ui.gradient(this,0xFF29254D,0xFF122D3C,0xFF555C82,17));
        LinearLayout overview=new LinearLayout(this);overview.setGravity(Gravity.CENTER_VERTICAL);mission.addView(overview);
        LinearLayout desc=col();desc.setBackgroundColor(Color.TRANSPARENT);overview.addView(desc,new LinearLayout.LayoutParams(0,-2,1));
        label(desc,sandbox?"沙盒  /  独立存档":"战役  /  "+VirusBalance.MODES[mode],12,Ui.ACCENT);
        label(desc,"第 "+selectedStage+" 关"+(selectedStage%5==0?" · BOSS":""),26,Ui.INK);
        label(desc,"HP "+VirusBalance.hp(selectedStage)+"  ·  初始 "+VirusBalance.count(selectedStage)+" 只",13,Ui.MUTED);
        int skinId=VirusArt.skinIndex(data.prefs.getInt("shipSkin",0));ImageView shipIcon=new ImageView(this);shipIcon.setImageBitmap(VirusArt.shipPreview(this,skinId,data.prefs.getBoolean("rasterPack",true)));shipIcon.setContentDescription("当前机体 "+VirusArt.SHIPS[skinId]);shipIcon.setScaleType(ImageView.ScaleType.FIT_CENTER);overview.addView(shipIcon,new LinearLayout.LayoutParams(dp(96),dp(92)));
        LinearLayout stages=row(mission);btn(stages,"‹ 上一关",()->{selectedStage=Math.max(1,selectedStage-1);showMenu();}).setEnabled(selectedStage>1);
        btn(stages,"选关 · "+data.stage,this::chooseStage);btn(stages,"下一关 ›",()->{selectedStage=Math.min(data.stage,selectedStage+1);showMenu();}).setEnabled(selectedStage<data.stage);
        LinearLayout modes=row(mission);btn(modes,"模式 · "+VirusBalance.MODES[mode],this::chooseMode);btn(modes,sandbox?"返回战役":"切换沙盒",()->{sandbox=!sandbox;load();applyAudio();showMenu();});
        LinearLayout upgrades=panel(menu);section(upgrades,"装备台 · 主炮");
        LinearLayout guns=row(upgrades);btn(guns,"火力 Lv."+data.power+"\n"+VirusBalance.cost(data.power)+" 金币",()->upgrade(0,0));btn(guns,"射速 Lv."+data.rate+"\n"+VirusBalance.cost(data.rate)+" 金币",()->upgrade(1,0));
        section(upgrades,"副武器 · 双槽");
        for(int slot=0;slot<2;slot++){final int s=slot;int w=slot==0?data.side:data.side2;LinearLayout r=row(upgrades);ImageView icon=new ImageView(this);icon.setImageResource((data.prefs.getBoolean("rasterPack",true)?VirusArt.PACK_WEAPON:VirusArt.WEAPON)[w]);icon.setContentDescription("副武器 "+(slot+1));r.addView(icon,new LinearLayout.LayoutParams(dp(40),dp(40)));
            btn(r,VirusBalance.WEAPONS[w]+" ▾",()->chooseWeapon(s));btn(r,w==0?"未装备":"Lv."+data.weapon[w]+"\n强化 "+VirusBalance.cost(data.weapon[w]),()->{if(w!=0)upgrade(2,w);}).setEnabled(w!=0);}
        LinearLayout gearPanel=panel(menu);section(gearPanel,"机体与装备");
        label(gearPanel,"核心 "+(data.rarity<0?"未装备":VirusBalance.RARITY[data.rarity])+"  ·  伤害 +"+data.bonus()+"%",16,Ui.INK);
        VirusGear.Stats gs=data.stats();label(gearPanel,"火力 +"+gs.damage+"%  ·  暴击 "+gs.crit+"%  ·  射速 +"+gs.rate+"%",13,Ui.MUTED);
        label(gearPanel,"套装 "+(gs.sets().isEmpty()?"未激活":gs.sets())+"\n联动 "+VirusGear.EVOLUTIONS[VirusGear.evolution(data.side,data.side2,data.weapon[data.side],data.weapon[data.side2])],12,Ui.MUTED);
        LinearLayout equipment=row(gearPanel);btn(equipment,"装备仓库",this::gear);btn(equipment,"涂装 · "+VirusArt.SHIPS[skinId],this::chooseSkin);
        LinearLayout extras=panel(menu);section(extras,"补给与战绩");
        LinearLayout tools=row(extras);btn(tools,"补给商城",this::shop);btn(tools,"图鉴 / 成就",this::collection);btn(tools,"里程碑",this::milestone);
        label(extras,"击杀 "+data.kills+"  ·  通关 "+data.clears+"  ·  无尽 "+data.record,13,Ui.MUTED);
        LinearLayout footer=col();Ui.chrome(footer);footer.setPadding(dp(12),dp(4),dp(12),dp(8));root.addView(footer);
        start=btn(row(footer),"开始第 "+selectedStage+" 关  ›",this::begin);Ui.primary(start);
    }
    private void chooseSkin(){
        LinearLayout list=col();list.setPadding(dp(10),dp(6),dp(10),dp(6));
        ScrollView scroller=new ScrollView(this);scroller.addView(list);
        final int selected=VirusArt.skinIndex(data.prefs.getInt("shipSkin",0));
        final boolean pack=data.prefs.getBoolean("rasterPack",true);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("选择机体涂装").setView(scroller).setNegativeButton("关闭",null).create();
        for(int i=0;i<VirusArt.SHIPS.length;i++){
            final int skin=i;
            LinearLayout item=new LinearLayout(this);item.setGravity(Gravity.CENTER_VERTICAL);
            item.setPadding(dp(8),dp(4),dp(10),dp(4));item.setMinimumHeight(dp(60));
            item.setBackground(Ui.ripple(this,i==selected?0xFF203B4D:Ui.PANEL,i==selected?Ui.ACCENT:Ui.LINE,12));
            ImageView preview=new ImageView(this);
            preview.setImageBitmap(VirusArt.shipPreview(this,i,pack));preview.setScaleType(ImageView.ScaleType.FIT_CENTER);
            preview.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);item.addView(preview,new LinearLayout.LayoutParams(dp(52),dp(52)));
            TextView wording=text(VirusArt.SHIPS[i]+(i==selected?"  ·  当前":""),15,Ui.INK,true);wording.setPadding(dp(8),0,0,0);
            item.addView(wording,new LinearLayout.LayoutParams(0,-2,1));
            item.setContentDescription(wording.getText());item.setFocusable(true);
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.bottomMargin=dp(6);list.addView(item,lp);
            item.setOnClickListener(v->{data.prefs.edit().putInt("shipSkin",skin).apply();dialog.dismiss();showMenu();});
        }
        dialog.show();
    }
    private void chooseStage(){String[] items=new String[data.stage];for(int i=0;i<items.length;i++)items[i]="第 "+(i+1)+" 关"+((i+1)%5==0?" · BOSS":"");new AlertDialog.Builder(this).setTitle("已解锁关卡").setItems(items,(d,i)->{selectedStage=i+1;showMenu();}).show();}
    private void chooseMode(){new AlertDialog.Builder(this).setTitle("选择玩法").setSingleChoiceItems(VirusBalance.MODES,mode,(d,i)->{mode=i;d.dismiss();showMenu();}).setNegativeButton("取消",null).show();}
    private void chooseWeapon(int slot){
        String[] names=VirusBalance.WEAPONS.clone();for(int i=1;i<names.length;i++)names[i]+=" · "+(data.stage<VirusBalance.unlock(i)?"第"+VirusBalance.unlock(i)+"关解锁":"Lv."+data.weapon[i]);
        new AlertDialog.Builder(this).setTitle("选择副武器").setItems(names,(d,i)->{
            if(data.stage<VirusBalance.unlock(i)){toast("尚未解锁");return;}
            if(i!=0&&(slot==0?data.side2:data.side)==i){toast("两个槽位不能装备相同武器");return;}
            if(slot==0)data.side=i;else data.side2=i;save();showMenu();
        }).show();
    }
    private void upgrade(int type,int weapon){
        int lv=type==0?data.power:type==1?data.rate:data.weapon[weapon];
        if(lv>=100){toast("已满级");return;}int cost=VirusBalance.cost(lv),crystal=lv%10==9?1:0;
        if(data.coins<cost||data.crystals<crystal){toast("需要 "+cost+" 金币、"+crystal+" 晶体");return;}
        data.coins-=cost;data.crystals-=crystal;if(type==0)data.power++;else if(type==1)data.rate++;else data.weapon[weapon]++;
        save();showMenu();audio.play(VirusAudio.UPGRADE);toast("强化成功"+(crystal>0?" · 突破！":""));
    }
    private void gear(){
        String[] items=new String[3];for(int i=0;i<3;i++){int set=data.equipped[i];items[i]=VirusGear.SLOTS[i]+"："+(set<0?"未装备":VirusGear.SETS[set]+" · "+VirusBalance.RARITY[data.owned[VirusGear.index(i,set)]]);}
        new AlertDialog.Builder(this).setTitle("装备仓库").setItems(items,(d,i)->gearSlot(i)).setNeutralButton("定向制造",(d,w)->craftSlot()).setPositiveButton("套装与联动",(d,w)->new AlertDialog.Builder(this).setTitle("构筑说明").setMessage("炮管：火力与暴击；引擎：射速与副炮冷却；装甲：护盾与无敌时长。\n烈焰2件+15%暴击，3件+25%火力；极光2件+15%射速，3件+20%冷却缩减；堡垒2件+1护盾，3件+2技能。\n双副炮均达到20级：散射+裂变=熔岩弹幕；电弧+冰冻=极光风暴；激光+黑洞=聚变奇点；炮台+飞刀=自动防御。").setPositiveButton("关闭",null).show()).show();
    }
    private void gearSlot(int slot){
        String[] items=new String[4];for(int set=0;set<3;set++){int q=data.owned[VirusGear.index(slot,set)];items[set]=VirusGear.SETS[set]+" · "+(q<0?"未拥有":VirusBalance.RARITY[q]);}items[3]="卸下";
        new AlertDialog.Builder(this).setTitle(VirusGear.SLOTS[slot]).setItems(items,(d,i)->{if(i<3&&data.owned[VirusGear.index(slot,i)]<0){toast("尚未拥有");return;}data.equipped[slot]=i==3?-1:i;save();showMenu();}).show();
    }
    private void craftSlot(){
        new AlertDialog.Builder(this).setTitle("定向制造：选择部位").setItems(VirusGear.SLOTS,(d,slot)->new AlertDialog.Builder(this).setTitle("选择套装（6核心→史诗）").setItems(VirusGear.SETS,(a,set)->{
            if(data.cores<6){toast("需要6核心");return;}int idx=VirusGear.index(slot,set);if(data.owned[idx]>=2){toast("已有同级或更高品质");return;}
            data.cores-=6;data.acquire(slot,set,2);save();showMenu();rewardDialog("装备制造完成",VirusGear.SETS[set]+" · "+VirusGear.SLOTS[slot]+" · 史诗",0,()->{});
        }).show()).show();
    }
    private void rewardDialog(String title,String message,int gold,Runnable next){
        audio.play(VirusAudio.REWARD);
        android.widget.LinearLayout content=col();content.setPadding(Ui.dp(this,16),Ui.dp(this,12),Ui.dp(this,16),Ui.dp(this,12));
        label(content,message,16,Color.WHITE);
        VirusRewardView animation=new VirusRewardView(this,gold,data.coins);content.addView(animation,new LinearLayout.LayoutParams(-1,Ui.dp(this,160)));
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle(title).setView(content).setPositiveButton("确定",(d,w)->next.run()).create();
        dialog.setOnDismissListener(d->animation.stop());dialog.show();animation.play();
    }
    private void shop(){
        String[] items={"兑换补给：1000 金币 → 5 晶体","兑换核心：5 晶体 → 1 核心","定向装备：10 核心 → 传奇核心","补给箱：1000 金币（"+(data.randomRewards?"公开随机":"确定奖励")+"）","高级补给：10 核心（"+(data.randomRewards?"公开随机":"确定奖励")+"）",sandbox?"沙盒补给：免费 100万金币、100晶体、100核心":"普通存档：无真实付费"};
        String probabilities="普通55% · 稀有28% · 史诗12% · 传奇4% · 神话1%\n连续29次未获传奇及以上，第30次必出传奇。当前 "+data.misses+"/30。重复装备保留最高品质并返还晶体。";
        new AlertDialog.Builder(this).setTitle("离线模拟商城").setMessage(probabilities).setPositiveButton("查看商品",(d,w)->new AlertDialog.Builder(this).setTitle("虚拟货币商品").setItems(items,(a,i)->purchase(i)).setNegativeButton("关闭",null).show()).setNegativeButton("关闭",null).show();
    }
    private void purchase(int i){
        int gold=i==0||i==3?1000:0,crystal=i==1?5:0,core=i==2||i==4?10:0;
        if(i==5&&!sandbox)return;
        if(data.coins<gold||data.crystals<crystal||data.cores<core){toast("虚拟货币不足");return;}
        data.coins-=gold;data.crystals-=crystal;data.cores-=core;String result="";
        if(i==0){data.crystals=VirusProfile.add(data.crystals,5);result="获得 5 晶体";}
        else if(i==1){data.cores=VirusProfile.add(data.cores,1);result="获得 1 核心";}
        else if(i==5){data.coins=VirusProfile.add(data.coins,1000000);data.crystals=VirusProfile.add(data.crystals,100);data.cores=VirusProfile.add(data.cores,100);result="沙盒补给已领取";}
        else{
            int rarity=i==2?3:data.randomRewards?VirusBalance.rarity(random.nextInt(100),data.misses):i==4?3:1;
            if(i!=2&&data.randomRewards)data.misses=rarity>=3?0:data.misses+1;
            if(rarity<=data.rarity)data.crystals=VirusProfile.add(data.crystals,rarity+1);
            data.rarity=Math.max(data.rarity,rarity);int slot=data.randomRewards&&i!=2?random.nextInt(3):data.clears%3;int set=data.randomRewards&&i!=2?random.nextInt(3):(data.clears/3)%3;data.acquire(slot,set,rarity);result="获得 "+VirusBalance.RARITY[rarity]+" 核心 · 伤害 +"+VirusBalance.rarityBonus(rarity)+"%\n装备："+VirusGear.SETS[set]+" · "+VirusGear.SLOTS[slot];
        }
        save();showMenu();rewardDialog("补给到账",result,0,()->{});
    }
    private void collection(){
        StringBuilder b=new StringBuilder("武器图鉴\n");for(int i=1;i<VirusBalance.WEAPONS.length;i++)b.append(data.stage>=VirusBalance.unlock(i)?"✓ ":"🔒 ").append(VirusBalance.WEAPONS[i]).append(" · 第 ").append(VirusBalance.unlock(i)).append(" 关\n");
        b.append("\n击杀成就：").append(data.kills).append("/1000\n通关成就：").append(data.clears).append("/30\n最高积分：").append(data.best);
        new AlertDialog.Builder(this).setTitle("图鉴与成就").setMessage(b.toString()).setPositiveButton("关闭",null).show();
    }
    private void milestone(){
        int reached=(data.stage-1)/5;
        if(reached<=data.claimed){toast("下一个里程碑：第 "+((data.claimed+1)*5)+" 关");return;}
        int n=reached-data.claimed;data.claimed=reached;data.coins=VirusProfile.add(data.coins,n*300);data.crystals=VirusProfile.add(data.crystals,n*3);data.cores=VirusProfile.add(data.cores,n);save();showMenu();
        new AlertDialog.Builder(this).setTitle("里程碑奖励").setMessage("金币 +"+n*300+" · 晶体 +"+n*3+" · 核心 +"+n).setPositiveButton("领取完成",null).show();
    }
    private void begin(){
        playing=true;paused=false;root=col();setContentView(root);
        LinearLayout top=row(root);Ui.chrome(top);btn(top,"‹ 工坊",this::onBackPressed);combatTitle=text("第 "+selectedStage+" 关 · "+VirusBalance.MODES[mode],14,Ui.INK,true);combatTitle.setGravity(Gravity.CENTER);top.addView(combatTitle,new LinearLayout.LayoutParams(0,-1,2));pause=btn(top,"暂停",this::togglePause);
        game=new VirusView(this,this::finished,audio,data.prefs.getBoolean("rasterPack",true));game.setHaptics(data.prefs.getBoolean("haptics",true));game.setShipSkin(data.prefs.getInt("shipSkin",0));root.addView(game,new LinearLayout.LayoutParams(-1,0,1));
        skillRow=row(root);Ui.chrome(skillRow);skills=new Button[]{btn(skillRow,"火力 ×2",()->skill(0)),btn(skillRow,"射速 ×2",()->skill(1)),btn(skillRow,"护盾击退",()->skill(2))};game.setSkillListener(n->refreshSkills());
        game.start(selectedStage,data.power,data.rate,data.side,data.weapon[data.side]);
        game.model.configure(mode,data.side2,data.weapon[data.side2],data.bonus(),data.assist&&data.failures>=3);game.model.equip(data.stats());refreshSkills();
    }
    private void skill(int i){if(!playing||paused||game==null)return;game.model.skill(i);refreshSkills();}
    private void togglePause(){if(!playing)return;paused=!paused;game.suspend(paused);pause.setText(paused?"继续":"暂停");refreshSkills();}
    private void finished(boolean win,int reward,int score){
        if(!playing||isFinishing()||isDestroyed())return;
        VirusModel m=game.model;playing=false;audio.play(win?VirusAudio.WIN:VirusAudio.LOSE);
        data.coins=VirusProfile.add(data.coins,Math.max(reward,win?0:20));data.best=Math.max(data.best,score);data.kills=VirusProfile.add(data.kills,m.kills);
        if(mode==VirusBalance.ENDLESS){data.record=Math.max(data.record,m.level);data.crystals=VirusProfile.add(data.crystals,m.endlessCleared);}
        if(win&&mode!=VirusBalance.ENDLESS&&selectedStage%5==0){int slot=(selectedStage/5-1)%3,set=((selectedStage/5-1)/3)%3;data.acquire(slot,set,Math.min(4,selectedStage/25));}
        if(win){data.clears=VirusProfile.add(data.clears,1);data.failures=0;data.crystals=VirusProfile.add(data.crystals,selectedStage%5==0?3:1);if(selectedStage%5==0)data.cores=VirusProfile.add(data.cores,1);
            if(mode!=VirusBalance.ENDLESS&&selectedStage==data.stage)data.stage=Math.min(VirusBalance.MAX_STAGE,data.stage+1);
        }else data.failures=VirusProfile.add(data.failures,1);
        save();int cleared=selectedStage;if(win&&mode!=VirusBalance.ENDLESS)selectedStage=Math.min(data.stage,selectedStage+1);
        showMenu();showResult(win,cleared,m.kills,m.peakCombo,score,m.endlessCleared,Math.max(reward,win?0:20));
    }
    private void showResult(boolean win,int cleared,int kills,int combo,int score,int waves,int reward){
        android.app.Dialog dialog=new android.app.Dialog(this);
        ScrollView scroller=new ScrollView(this);scroller.setFillViewport(true);
        LinearLayout content=col();content.setPadding(dp(14),dp(12),dp(14),dp(10));
        content.setBackground(Ui.gradient(this,0xFF252644,0xFF111C30,win?0xFF528A87:0xFF785969,20));
        scroller.addView(content);dialog.setContentView(scroller);
        LinearLayout head=new LinearLayout(this);head.setGravity(Gravity.CENTER_VERTICAL);content.addView(head);
        LinearLayout words=col();words.setBackgroundColor(Color.TRANSPARENT);head.addView(words,new LinearLayout.LayoutParams(0,-2,1));
        label(words,"关卡 "+cleared+"  /  "+VirusBalance.MODES[mode],12,win?Ui.ACCENT:0xFFFFAEB8);
        label(words,win?"战斗胜利":"挑战结束",25,Ui.INK);
        ImageView badge=new ImageView(this);badge.setImageResource(win?R.drawable.virus_pack_star:R.drawable.virus_pack_shield);
        badge.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);badge.setPadding(dp(9),dp(9),dp(9),dp(9));
        head.addView(badge,new LinearLayout.LayoutParams(dp(52),dp(52)));
        LinearLayout statRow=new LinearLayout(this);content.addView(statRow);wallet(statRow,"击破",kills,Ui.ACCENT);
        wallet(statRow,"最高连击",combo,Ui.GOLD);wallet(statRow,"积分",score,0xFFCBBAFF);
        if(mode==VirusBalance.ENDLESS)label(content,"完成 "+waves+" 波",12,Ui.MUTED);
        if(win&&cleared%5==0&&mode!=VirusBalance.ENDLESS)label(content,"首领装备已入库",12,Ui.ACCENT);
        VirusRewardView anim=new VirusRewardView(this,reward,data.coins);
        LinearLayout.LayoutParams panel=new LinearLayout.LayoutParams(-1,dp(129));panel.topMargin=dp(8);content.addView(anim,panel);
        LinearLayout actions=row(content);btn(actions,"返回工坊",dialog::dismiss);
        Ui.primary(btn(actions,win?"继续战斗":"再次挑战",()->{dialog.dismiss();begin();}));
        dialog.setOnDismissListener(d->anim.stop());dialog.show();
        android.view.Window window=dialog.getWindow();
        if(window!=null){
            window.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(Color.TRANSPARENT));
            window.setLayout(Math.min(dp(430),getResources().getDisplayMetrics().widthPixels-dp(24)),-2);
        }
        anim.play();
    }
    private void settings(){
        String[] labels={"击破振动","游戏音效","随机补给箱（关闭后固定奖励）","连续失败辅助护盾","新版 PNG 素材（关闭恢复旧版）"};
        boolean[] checked={data.prefs.getBoolean("haptics",true),data.prefs.getBoolean("sound",true),data.randomRewards,data.assist,data.prefs.getBoolean("rasterPack",true)};
        new AlertDialog.Builder(this).setTitle("游戏设置").setMultiChoiceItems(labels,checked,(d,i,on)->{
            if(i==0)data.prefs.edit().putBoolean("haptics",on).apply();if(i==1){data.prefs.edit().putBoolean("sound",on).apply();applyAudio();}if(i==2)data.randomRewards=on;if(i==3)data.assist=on;if(i==4)data.prefs.edit().putBoolean("rasterPack",on).apply();save();
        }).setNeutralButton("音量与试听",(d,w)->audioSettings()).setPositiveButton("关闭",(d,w)->{if(!playing)showMenu();}).show();
    }
    private void audioSettings(){LinearLayout content=col();label(content,"音效音量",16,Color.WHITE);android.widget.SeekBar seek=new android.widget.SeekBar(this);seek.setMax(100);seek.setProgress(data.prefs.getInt("soundVolume",75));content.addView(seek);seek.setOnSeekBarChangeListener(new android.widget.SeekBar.OnSeekBarChangeListener(){public void onProgressChanged(android.widget.SeekBar s,int n,boolean user){if(user){data.prefs.edit().putInt("soundVolume",n).apply();applyAudio();}}public void onStartTrackingTouch(android.widget.SeekBar s){}public void onStopTrackingTouch(android.widget.SeekBar s){audio.play(VirusAudio.POP);}});new AlertDialog.Builder(this).setTitle("音效设置").setView(content).setNeutralButton("逐个试听",(d,w)->new AlertDialog.Builder(this).setTitle("音效资源包").setItems(VirusAudio.LABELS,(x,i)->audio.play(i)).show()).setPositiveButton("完成",null).show();}
    @Override protected void onPause(){if(playing&&!paused)togglePause();if(audio!=null)audio.pause();super.onPause();}
    @Override protected void onSaveInstanceState(Bundle out){out.putBoolean("sandbox",sandbox);super.onSaveInstanceState(out);}
    @Override protected void onDestroy(){if(game!=null)game.release();if(audio!=null)audio.release();super.onDestroy();}
    @Override public void onBackPressed(){
        if(!playing){finish();return;}if(!paused)togglePause();
        new AlertDialog.Builder(this).setTitle("退出本局？").setMessage("已保存的成长不受影响，本局未结算收益不保存。").setPositiveButton("返回工坊",(d,w)->showMenu()).setNegativeButton("继续",(d,w)->{if(paused)togglePause();}).show();
    }
}
