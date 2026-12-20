package com.z2846852.better;

import android.animation.ValueAnimator;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.DialogInterface;
import android.graphics.Typeface;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;
import java.util.Locale;
import java.util.Random;

public final class VirusActivity extends Activity {
    private static final int CYAN = -9505824;
    private static final int GOLD = -11642;
    private static final int ICE = -4399361;
    private VirusAudio audio;
    private TextView combatTitle;
    private VirusProfile data;
    private android.content.SharedPreferences guidePrefs;
    private VirusView briefingTitleOwner;
    private boolean expanded;
    private VirusView game;
    private LinearLayout menu;
    private int mode;
    private Dialog overlay;
    private Button pause;
    private boolean paused;
    private boolean playing;
    private final Random random = new Random();
    private LinearLayout root;
    private VirusRun run;
    private boolean sandbox;
    private int selectedStage;
    private LinearLayout skillRow;
    private Button[] skills;
    private VirusSlots slots;
    private Button start;
    private Button hangarRelayGuide;
    private TextView summary;

    private boolean motion() {
        if (this.data.prefs.getBoolean("lessMotion", false)) {
            return false;
        }
        return Build.VERSION.SDK_INT < 26 || ValueAnimator.areAnimatorsEnabled();
    }

    private int dp(float n) {
        return Ui.dp(this, n);
    }

    private LinearLayout panel(LinearLayout parent) {
        LinearLayout c = col();
        c.setBackground(Ui.stroke(-15327436, -13351839, 16.0f, this));
        c.setPadding(dp(10.0f), dp(8.0f), dp(10.0f), dp(8.0f));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(dp(12.0f), dp(4.0f), dp(12.0f), dp(4.0f));
        parent.addView(c, lp);
        return c;
    }

    private TextView text(String s, int size, int color, boolean bold) {
        TextView t = Ui.text(this, s, size, color);
        if (bold) {
            t.setTypeface(Typeface.DEFAULT, 1);
        }
        return t;
    }

    private void section(LinearLayout parent, String title) {
        TextView t = text(title, 14, -7804709, true);
        t.setPadding(dp(6.0f), dp(10.0f), dp(6.0f), dp(5.0f));
        parent.addView(t);
    }

    private void wallet(LinearLayout parent, String name, int amount, int color) {
        LinearLayout c = col();
        c.setBackground(Ui.stroke(-15722195, -13614501, 10.0f, this));
        c.setGravity(17);
        TextView caption = text(name, 11, -5259560, false);
        caption.setGravity(17);
        c.addView(caption);
        TextView n = text(Integer.toString(amount), 18, color, true);
        n.setMaxLines(1);
        if (Build.VERSION.SDK_INT >= 26) {
            n.setAutoSizeTextTypeUniformWithConfiguration(11, 18, 1, 2);
        }
        c.addView(n, new LinearLayout.LayoutParams(-1, -2));
        n.setGravity(17);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(56.0f), 1.0f);
        lp.setMargins(dp(3.0f), 0, dp(3.0f), 0);
        parent.addView(c, lp);
    }

    private static final String RESERVE_KEY="reserveChoice";
    private int reserveChoice(){
        return VirusBalance.limit(data.prefs.getInt(RESERVE_KEY,0),0,VirusRebuildEquipment.RESERVE_NAMES.length-1);
    }
    private void chooseReserve(){
        if(playing||overlay!=null)return;
        LinearLayout content=sheet(CYAN,true);
        Dialog dialog=overlay;
        label(content,"主动副武器",22,Ui.INK);
        label(content,"整趟只装一把。底部独立按键手动发射，自动副炮不受影响。",14,Ui.MUTED);
        for(int i=0;i<VirusRebuildEquipment.RESERVE_NAMES.length;i++){
            final int choice=i;
            btn(row(content),(i==reserveChoice()?"✓  ":"")+VirusRebuildEquipment.RESERVE_NAMES[i],()->{
                data.prefs.edit().putInt(RESERVE_KEY,choice).apply();
                dialog.dismiss();showMenu();
            });
            label(content,VirusRebuildEquipment.RESERVE_TIPS[i],13,Ui.MUTED);
        }
        btn(row(content),"返回",dialog::dismiss);
    }
    private long workshopPower(){
        VirusModel m=new VirusModel();
        m.rebuilt=true;m.start(selectedStage,data.power,data.rate,data.side,data.weapon[data.side]);
        m.configure(mode,data.side2,data.weapon[data.side2],data.bonus(),false);
        m.equip(data.stats());m.loadout.begin(reserveChoice(),Math.max(0,m.maxSkills-3));
        return VirusRebuildEquipment.power(m);
    }
    private void refreshSkills() {
        if (skills == null || game == null) return;
        boolean enabled = playing && !paused && !game.isPreparing();
        VirusModel m=game.model;
        for(int i=0;i<3;i++){
            skills[i].setEnabled(enabled&&m.loadout.canUse(m,i));
            String shortName=i==0?"修复":i==1?"干扰":"相位";
            skills[i].setText(shortName+" "+m.loadout.remaining(i));
            skills[i].setContentDescription(shortName+"，剩余 "+m.loadout.remaining(i)+" 次；"+VirusRebuildEquipment.ITEM_TIPS[i]);
        }
        int seconds=(int)Math.ceil(m.loadout.reserveRemaining());
        skills[3].setEnabled(enabled&&m.loadout.canFireReserve(m));
        skills[3].setText(seconds>0?"副武 "+seconds+"s":"副武器");
        skills[3].setContentDescription(VirusRebuildEquipment.RESERVE_NAMES[reserveChoice()]
                +(seconds>0?"，冷却 "+seconds+" 秒":"，主动发射"));
    }
    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        this.sandbox = state != null && state.getBoolean("sandbox");
        load();
        guidePrefs = getSharedPreferences("virus_guide_rebuild_v1", MODE_PRIVATE);
        this.audio = new VirusAudio(this);
        applyAudio();
        getWindow().setStatusBarColor(-16052195);
        getWindow().setNavigationBarColor(-16052195);
        showMenu();
    }

    public void applyAudio() {
        if (this.audio != null) {
            boolean on=this.data.prefs.getBoolean("sound", true);
            this.audio.configure(on, this.data.prefs.getInt("soundVolume", 75));
            this.audio.configureMusic(on, this.data.prefs.getInt("musicVolume", VirusScoreCatalog.DEFAULT_VOLUME));
        }
    }

    private void load() {
        this.slots = new VirusSlots(this, this.sandbox);
        this.data = this.slots.read(this.sandbox);
        this.selectedStage = this.data.stage;
    }

    private boolean save() {
        if (this.data.save()) {
            return true;
        }
        toast("未能持久保存，请检查存储空间");
        load();
        return false;
    }

    private void toast(String s) {
        Toast.makeText(this, s, 0).show();
    }

    private LinearLayout col() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(1);
        l.setBackgroundColor(-16052195);
        return l;
    }

    private LinearLayout row(LinearLayout parent) {
        LinearLayout r = new LinearLayout(this);
        r.setGravity(16);
        r.setPadding(dp(2.0f), 0, dp(2.0f), 0);
        parent.addView(r, new LinearLayout.LayoutParams(-1, dp(54.0f)));
        return r;
    }

    private Button btn(LinearLayout row, String title, final Runnable action) {
        Button b = Ui.button(this, title, -15327436);
        b.setTextSize(13.0f);
        if (Build.VERSION.SDK_INT >= 26) {
            b.setAutoSizeTextTypeUniformWithConfiguration(10, 14, 1, 2);
        }
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, -1, 1.0f);
        lp.setMargins(dp(3.0f), dp(3.0f), dp(3.0f), dp(3.0f));
        row.addView(b, lp);
        b.setOnClickListener((view) -> activateClick(action, view));
        if(motion())VirusChrome.press(b);
        return b;
    }

    private void activateClick(Runnable action, View v) {
        if (this.audio != null) {
            this.audio.play(24);
        }
        action.run();
    }

    private void label(LinearLayout parent, String title, int size, int color) {
        TextView t = Ui.text(this, title, size, color);
        t.setPadding(dp(8.0f), dp(6.0f), dp(8.0f), dp(4.0f));
        if (size >= 18) {
            t.setTypeface(Typeface.DEFAULT, 1);
        }
        parent.addView(t);
    }

    private void showMenu() {
        String str;
        LinearLayout top;
        FrameLayout hero;
        StringBuilder sbAppend;
        String str2;
        if (this.game != null) {
            this.game.release();
            this.game = null;
        }
        this.paused = false;
        this.playing = false;
        this.briefingTitleOwner = null;
        this.skills = null;
        this.root = col();
        setContentView(this.root);
        LinearLayout top2 = row(this.root);
        btn(top2, "‹ 大厅", () -> finish());
        TextView title = text("病毒大作战", 18, -854529, true);
        title.setGravity(17);
        top2.addView(title, new LinearLayout.LayoutParams(0, -1, 2.0f));
        btn(top2, "玩法", this::showGuideCenter);
        btn(top2, "设置", this::settings);
        final ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        this.root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1.0f));
        this.menu = col();
        scroll.addView(this.menu);
        int skin = VirusArt.skinIndex(this.data.prefs.getInt("shipSkin", 0));
        boolean pack = this.data.prefs.getBoolean("rasterPack", true);
        LinearLayout mission = panel(this.menu);
        mission.setBackground(Ui.gradient(this, 0xff101b36, 0xff0b1226, 0xff334760, 19.0f));
        FrameLayout hero2 = new FrameLayout(this);
        mission.addView(hero2, new LinearLayout.LayoutParams(-1, -2));
        FrameLayout hero3 = hero2;
        View cover = pack ? VirusMissionBadge.create(this, selectedStage, skin) : null;
        if (cover == null) cover = new VirusOrbit.Hangar(this, selectedStage, skin, pack, motion());
        hero3.addView(cover, new FrameLayout.LayoutParams(-1, dp(133), 16));
        LinearLayout words = col();
        words.setGravity(16);
        words.setPadding(0, 0, 0, dp(12));
        words.setMinimumHeight(dp(133));
        words.setBackgroundColor(0);
        hero3.addView(words, new FrameLayout.LayoutParams(-1, -2));
        int end = ((this.selectedStage + 4) / 5) * 5;
        StringBuilder sb = new StringBuilder();
        if (this.sandbox) {
            str = "沙盒";
        } else {
            str = this.slots.usingFresh() ? "新航程" : "战役";
        }
        int sectorInk = VirusOrbit.LIGHT[VirusOrbit.chapter(selectedStage)];
        label(words, sb.append(str).append("   /   第 ").append(this.selectedStage).append(" 关").toString(),
                13, sectorInk);
        VirusStagePlan briefing=VirusStagePlan.plan(selectedStage,mode);
        TextView route = text(briefing.name, 24, -854529, true);
        route.setMaxLines(1);
        route.setPadding(dp(6.0f), 0, 0, 0);
        if (Build.VERSION.SDK_INT >= 26) {
            route.setAutoSizeTextTypeUniformWithConfiguration(15, 24, 1, 2);
        }
        int cardTextWidth = Math.max(108,
                Math.min(187, getResources().getConfiguration().screenWidthDp - 112));
        words.addView(route, new LinearLayout.LayoutParams(dp(cardTextWidth), dp(39)));
        label(words, (this.selectedStage == end ? "首领战" : "第 " + end + " 关首领") + " · " + VirusBoss.NAMES[VirusBoss.kind(end)], 12, GOLD);
        StringBuilder wavePreview=new StringBuilder();
        for(VirusStagePlan.Wave wave:briefing.waves){
            if(wavePreview.length()>0)wavePreview.append("  ›  ");
            wavePreview.append(wave.name);
        }
        label(mission,wavePreview.toString(),13,ICE);
        label(mission,"战力 "+VirusRebuildHud.compact(workshopPower())
                +"   /   全关总血量 "+VirusRebuildHud.compact(briefing.totalHp),15,Ui.INK);
        hangarRelayGuide=btn(row(mission),hangarGuideLabel(),this::showRelayGuide);
        hangarRelayGuide.setBackground(Ui.ripple(this,0xff182947,0xff324a71,12));
        hangarRelayGuide.setTextColor(ICE);
        LinearLayout nodes = row(mission);
        int i = end - 4;
        while (i <= end) {
            final int stage = i;
            LinearLayout words2 = words;
            int stars = this.data.stars(this.mode, i);
            StringBuilder sb2 = new StringBuilder();
            TextView route2 = route;
            String str3 = "";
            if (stage == end) {
                top = top2;
                hero = hero3;
                sbAppend = new StringBuilder().append("◆ ");
            } else {
                top = top2;
                hero = hero3;
                sbAppend = new StringBuilder().append("");
            }
            StringBuilder sbAppend2 = sb2.append(sbAppend.append(i).toString());
            if (stars == 0) {
                str2 = "";
            } else {
                str2 = "";
                str3 = "\n" + "★★★".substring(0, stars);
            }
            String caption = sbAppend2.append(str3).toString();
            Button node = btn(nodes, caption, () -> selectStage(stage));
            node.setContentDescription("第 " + i + " 关 · " + VirusStagePlan.plan(i,mode).name + (i > this.data.stage ? " · 未解锁" : stars > 0 ? " · " + stars + " 星" : str2));
            if (i == this.selectedStage) {
                Ui.primary(node);
            } else if (i <= this.data.stage) {
                node.setTextColor(i == end ? GOLD : CYAN);
            } else {
                node.setEnabled(false);
            }
            VirusChrome.node(node,i==this.selectedStage,i==end);
            i++;
            words = words2;
            route = route2;
            top2 = top;
            hero3 = hero;
        }
        LinearLayout actions = row(mission);
        btn(actions, "选关 " + this.data.stage, () -> chooseStage());
        btn(actions, VirusBalance.MODES[this.mode] + " ▾", () -> chooseMode());
        btn(actions, "重开新航程", this::confirmReset);
        if (this.slots.usingFresh()) {
            btn(row(mission), "切回本版初始档", () -> restore());
        }
        LinearLayout loadout=panel(this.menu);
        section(loadout,"战备");
        label(loadout,briefing.hint,13,Ui.MUTED);
        label(loadout,VirusRebuildEquipment.POWER_EXPLANATION,12,Ui.MUTED);
        btn(row(loadout),"换副武器 · "+VirusRebuildEquipment.RESERVE_NAMES[reserveChoice()],this::chooseReserve);
        LinearLayout guns = panel(this.menu);
        LinearLayout heading = new LinearLayout(this);
        heading.setGravity(16);
        guns.addView(heading);
        TextView headingText = text("主炮   /   " + VirusRebuildBalance.lanes(this.data.power) + " 路", 15, -854529, true);
        heading.addView(headingText, new LinearLayout.LayoutParams(0, -2, 1.0f));
        label(heading, "金币  " + this.data.coins, 15, GOLD);
        LinearLayout buy = row(guns);
        upgradeCard(buy, 0, this.data.power);
        upgradeCard(buy, 1, this.data.rate);
        int next = 1;
        while (next < VirusBalance.WEAPONS.length && VirusBalance.unlock(next) <= this.data.stage) {
            next++;
        }
        String unlock = next < VirusBalance.WEAPONS.length ? "   ·   第 " + VirusBalance.unlock(next) + " 关解锁" + VirusBalance.WEAPONS[next] : "   ·   已全解锁";
        section(guns, "自动副炮" + unlock);
        int slot = 0;
        while (slot < 2) {
            final int index = slot;
            VirusProfile virusProfile = this.data;
            final int w = slot == 0 ? virusProfile.side : virusProfile.side2;
            int end2 = end;
            LinearLayout r = row(guns);
            LinearLayout guns2 = guns;
            ImageView icon = new ImageView(this);
            LinearLayout nodes2 = nodes;
            icon.setImageResource((pack ? VirusArt.PACK_WEAPON : VirusArt.WEAPON)[w]);
            LinearLayout heading2 = heading;
            icon.setContentDescription("副武器 " + (slot + 1));
            TextView headingText2 = headingText;
            r.addView(icon, new LinearLayout.LayoutParams(dp(36.0f), dp(36.0f)));
            btn(r, (w == 0 ? "选择副炮" : VirusBalance.WEAPONS[w]) + " ▾", () -> chooseWeapon(index));
            int lv = this.data.weapon[w];
            btn(r, w == 0 ? "空槽" : "Lv." + lv + "  " + price(lv), () -> upgradeWeapon(w)).setEnabled(w != 0 && lv < 100);
            slot++;
            end = end2;
            guns = guns2;
            heading = heading2;
            nodes = nodes2;
            headingText = headingText2;
        }
        LinearLayout tools = panel(this.menu);
        LinearLayout tabs = row(tools);
        Button archive = btn(tabs, "战术影像", this::showTacticalArchive);
        archive.setTextColor(ICE);
        archive.setContentDescription("战术影像，查看离线战区与首领演示");
        btn(tabs, "涂装 · " + VirusArt.SHIPS[skin], () -> chooseSkin());
        Button more = btn(tabs, this.expanded ? "收起装备与补给  ▴" : "装备与补给  ▾", () -> toggleExpanded(scroll));
        if (this.data.claimed < this.data.milestones()) {
            more.setTextColor(GOLD);
        }
        if (this.expanded) {
            extras(tools);
        }
        LinearLayout footer = col();
        footer.setPadding(dp(8.0f), dp(3.0f), dp(8.0f), dp(6.0f));
        this.root.addView(footer);
        LinearLayout launch = row(footer);
        Button boost = btn(launch, "▶ 模拟广告\n开局火力 ×2 · 8秒", () -> activateBoost());
        boost.setTextColor(GOLD);
        this.start = btn(launch, "开始第 " + this.selectedStage + " 关   ›", () -> begin());
        Ui.primary(this.start);
        VirusChrome.launch(this.start);
        ((LinearLayout.LayoutParams) this.start.getLayoutParams()).weight = 1.45f;
    }

    private void showTacticalArchive() {
        if (playing || overlay != null || isFinishing() || isDestroyed()) return;
        VirusArchiveBriefings.show(this);
    }

    private void showRelayGuide(){
        if(overlay!=null||playing)return;
        LinearLayout content=sheet(CYAN,true);
        Dialog dialog=overlay;
        VirusStagePlan p=VirusStagePlan.plan(selectedStage,mode);
        label(content,p.name+" · 作战简报",20,Ui.INK);
        label(content,p.hint+"\n计划总血量 "+VirusRebuildHud.compact(p.totalHp),14,Ui.MUTED);
        for(VirusStagePlan.Wave wave:p.waves){
            label(content,"第 "+wave.index+" 波 · "+wave.name+"   "+VirusRebuildHud.compact(wave.totalHp),16,Ui.INK);
            label(content,wave.hint,14,Ui.MUTED);
        }
        label(content,"回血先切治疗者；看见蓝色连线先拆护卫；爆裂体蓄力就出圈。干扰也能临时切断连线。",13,GOLD);
        LinearLayout actions=row(content);
        btn(actions,"返回",dialog::dismiss);
        Ui.primary(btn(actions,"立即出发",()->{dialog.dismiss();begin();}));
    }

    private void selectStage(int stage) {
        this.selectedStage = stage;
        showMenu();
    }

    private void upgradeWeapon(int w) {
        upgrade(2, w);
    }

    private void toggleExpanded(ScrollView scroll) {
        final int pos = scroll.getScrollY();
        this.expanded = !this.expanded;
        showMenu();
        final ScrollView updated = (ScrollView) this.menu.getParent();
        updated.post(() -> scrollHangar(updated, pos));
    }

    private void scrollHangar(ScrollView updated, int pos) {
        updated.scrollTo(0, this.expanded ? this.menu.getHeight() : pos);
    }

    private void activateBoost() {
        begin(true);
    }

    private void extras(LinearLayout panel) {
        label(panel, "晶体 " + this.data.crystals + "   ·   核心 " + this.data.cores + "   ·   核心伤害 +" + this.data.bonus() + "%", 14, ICE);
        VirusGear.Stats gs = this.data.stats();
        label(panel, "装备火力 +" + gs.damage + "%  ·  暴击 " + gs.crit + "%  ·  射速 +" + gs.rate + "%", 13, -5259560);
        label(panel, "套装 " + (gs.sets().isEmpty() ? "未激活" : gs.sets()) + "   ·   联动 " + VirusGear.EVOLUTIONS[VirusGear.evolution(this.data.side, this.data.side2, this.data.weapon[this.data.side], this.data.weapon[this.data.side2])], 12, -5259560);
        LinearLayout tools = row(panel);
        btn(tools, "装备仓库", () -> gear());
        btn(tools, "补给商城", () -> shop());
        btn(tools, "里程碑", () -> milestone());
        label(panel, "击杀 " + this.data.kills + "  ·  通关 " + this.data.clears + "  ·  无尽 " + this.data.record, 13, -5259560);
        LinearLayout more = row(panel);
        btn(more, "图鉴 / 成就", () -> collection());
        btn(more, this.sandbox ? "返回战役" : "切换沙盒", () -> toggleSandbox());
    }

    private void toggleSandbox() {
        this.sandbox = !this.sandbox;
        load();
        applyAudio();
        showMenu();
    }

    private String price(int level) {
        if (level >= 100) {
            return "满级";
        }
        return VirusBalance.cost(level) + " 金币" + (level % 10 == 9 ? " + 1 晶体" : "");
    }

    private void upgradeCard(LinearLayout line, final int type, int level) {
        String gain;
        VirusGear.Stats gear = this.data.stats();
        double factor = ((this.data.bonus() + gear.damage) / 100.0d) + 1.0d;
        double speed = ((gear.rate / 100.0d) + 1.0d) * 1.25d;
        if (type == 0) {
            gain = "单发 " + ((int) (VirusRebuildBalance.main(level) * factor)) + " → " + ((int) (VirusRebuildBalance.main(level + 1) * factor));
        } else {
            gain = String.format(Locale.ROOT, "每秒 %.1f → %.1f", Double.valueOf(VirusRebuildBalance.cadence(level) * speed), Double.valueOf(VirusRebuildBalance.cadence(level + 1) * speed));
        }
        Button b = btn(line, (type == 0 ? "火力" : "射速") + " Lv." + level + "   " + price(level) + (level < 100 ? "\n" + gain : ""), () -> purchaseUpgrade(type));
        if (level < 100) {
            if (this.data.coins >= VirusBalance.cost(level)) {
                if (level % 10 != 9 || this.data.crystals >= 1) {
                    b.setTextColor(CYAN);
                    b.setBackground(Ui.ripple(this, -15584962, -14130585, 12.0f));
                    return;
                }
                return;
            }
            return;
        }
        b.setEnabled(false);
    }

    private void purchaseUpgrade(int type) {
        upgrade(type, 0);
    }

    public void confirmReset() {
        if (this.playing || isFinishing() || isDestroyed()) return;
        String detail = this.slots.hasFresh() ? "会替换已有的新航程；原存档保留。" : "会创建一份新存档；原存档保留。";
        new AlertDialog.Builder(this).setTitle("重开新航程？")
                .setMessage("从第 1 关、普通难度、1 级主炮和 100 金币开始。" + detail)
                .setPositiveButton("重开并开战", (dialogInterface, i) -> resetToFirstStage(dialogInterface, i))
                .setNegativeButton("取消", null).show();
    }

    private void resetToFirstStage(DialogInterface d, int w) {
        if (this.playing || isFinishing() || isDestroyed()) return;
        if (!this.slots.reset()) {
            toast("未能重开新航程，请检查存储空间");
            return;
        }
        if (this.overlay != null) {
            this.overlay.dismiss();
        }
        load();
        this.mode = 0;
        applyAudio();
        showMenu();
        begin();
    }

    public void restore() {
        new AlertDialog.Builder(this).setTitle("切换到本版初始档？").setMessage("新航程也会保留，可从选关页继续。").setPositiveButton("切换", (dialogInterface, i) -> restoreOriginalSlot(dialogInterface, i)).setNegativeButton("取消", (DialogInterface.OnClickListener) null).show();
    }

    private void restoreOriginalSlot(DialogInterface d, int w) {
        switchSlot(false);
    }

    private void switchSlot(boolean fresh) {
        if (!this.slots.activate(fresh)) {
            toast("切换失败，请检查存储空间");
            return;
        }
        load();
        this.mode = 0;
        applyAudio();
        showMenu();
    }

    public void chooseSkin() {
        LinearLayout linearLayoutCol = col();
        float f = 10.0f;
        linearLayoutCol.setPadding(dp(10.0f), dp(6.0f), dp(10.0f), dp(6.0f));
        ScrollView scrollView = new ScrollView(this);
        scrollView.addView(linearLayoutCol);
        int selected = VirusArt.skinIndex(this.data.prefs.getInt("shipSkin", 0));
        boolean pack = this.data.prefs.getBoolean("rasterPack", true);
        final AlertDialog dialog = new AlertDialog.Builder(this).setTitle("选择机体涂装").setView(scrollView).setNegativeButton("关闭", (DialogInterface.OnClickListener) null).create();
        int i = 0;
        while (i < VirusArt.SHIPS.length) {
            final int skin = i;
            LinearLayout item = new LinearLayout(this);
            item.setGravity(16);
            item.setPadding(dp(8.0f), dp(4.0f), dp(f), dp(4.0f));
            item.setMinimumHeight(dp(60.0f));
            item.setBackground(Ui.ripple(this, i == selected ? -14664883 : -15327436, i == selected ? -7804709 : -13351839, 12.0f));
            ImageView preview = new ImageView(this);
            preview.setImageBitmap(VirusArt.shipPreview(this, i, pack));
            preview.setScaleType(ImageView.ScaleType.FIT_CENTER);
            preview.setImportantForAccessibility(2);
            item.addView(preview, new LinearLayout.LayoutParams(dp(52.0f), dp(52.0f)));
            TextView wording = text(VirusArt.SHIPS[i] + (i == selected ? "  ·  当前" : ""), 15, -854529, true);
            wording.setPadding(dp(8.0f), 0, 0, 0);
            item.addView(wording, new LinearLayout.LayoutParams(0, -2, 1.0f));
            item.setContentDescription(wording.getText());
            item.setFocusable(true);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
            lp.bottomMargin = dp(6.0f);
            linearLayoutCol.addView(item, lp);
            item.setOnClickListener((view) -> selectSkin(skin, dialog, view));
            i++;
            f = 10.0f;
        }
        dialog.show();
    }

    private void selectSkin(int skin, AlertDialog dialog, View v) {
        this.data.prefs.edit().putInt("shipSkin", skin).apply();
        dialog.dismiss();
        showMenu();
    }

    public void chooseStage() {
        String[] items = new String[this.data.stage];
        for (int i = 0; i < items.length; i++) {
            items[i] = "第 " + (i + 1) + " 关    " + VirusStagePlan.plan(i+1,mode).name + ((i + 1) % 5 == 0 ? " · BOSS" : "");
        }
        AlertDialog.Builder dialog = new AlertDialog.Builder(this).setTitle("已解锁关卡").setSingleChoiceItems(items, this.selectedStage - 1, (dialogInterface, i2) -> pickStage(dialogInterface, i2)).setNegativeButton("关闭", (DialogInterface.OnClickListener) null).setNeutralButton("重开新航程", (dialogInterface, i2) -> confirmResetFromStagePicker(dialogInterface, i2));
        if (!this.slots.usingFresh() && this.slots.hasFresh()) {
            dialog.setPositiveButton("继续新航程", (dialogInterface, i2) -> continueFreshSlot(dialogInterface, i2));
        }
        dialog.show();
    }

    private void pickStage(DialogInterface d, int i) {
        d.dismiss();
        this.selectedStage = i + 1;
        showMenu();
    }

    private void confirmResetFromStagePicker(DialogInterface d, int i) {
        confirmReset();
    }

    private void continueFreshSlot(DialogInterface d, int i) {
        switchSlot(true);
    }

    public void chooseMode() {
        new AlertDialog.Builder(this).setTitle("选择玩法").setSingleChoiceItems(VirusBalance.MODES, this.mode, (dialogInterface, i) -> pickMode(dialogInterface, i)).setNegativeButton("取消", (DialogInterface.OnClickListener) null).show();
    }

    private void pickMode(DialogInterface d, int i) {
        this.mode = i;
        d.dismiss();
        showMenu();
    }

    public void chooseWeapon(final int slot) {
        String[] names = (String[]) VirusBalance.WEAPONS.clone();
        for (int i = 1; i < names.length; i++) {
            names[i] = names[i] + " · " + (this.data.stage < VirusBalance.unlock(i) ? new StringBuilder().append("第").append(VirusBalance.unlock(i)).append("关解锁") : new StringBuilder().append("Lv.").append(this.data.weapon[i])).toString();
        }
        new AlertDialog.Builder(this).setTitle("选择副武器").setItems(names, (dialogInterface, i2) -> equipWeapon(slot, dialogInterface, i2)).show();
    }

    private void equipWeapon(int slot, DialogInterface d, int i) {
        if (this.data.stage < VirusBalance.unlock(i)) {
            toast("尚未解锁");
            return;
        }
        if (i != 0) {
            VirusProfile virusProfile = this.data;
            if ((slot == 0 ? virusProfile.side2 : virusProfile.side) == i) {
                toast("两个槽位不能装备相同武器");
                return;
            }
        }
        VirusProfile virusProfile2 = this.data;
        if (slot == 0) {
            virusProfile2.side = i;
        } else {
            virusProfile2.side2 = i;
        }
        save();
        showMenu();
    }

    private void upgrade(int type, int weapon) {
        int lv;
        String str;
        if (type == 0) {
            lv = this.data.power;
        } else {
            VirusProfile virusProfile = this.data;
            lv = type == 1 ? virusProfile.rate : virusProfile.weapon[weapon];
        }
        if (lv >= 100) {
            toast("已满级");
            return;
        }
        int cost = VirusBalance.cost(lv);
        int crystal = lv % 10 == 9 ? 1 : 0;
        if (this.data.coins < cost || this.data.crystals < crystal) {
            toast("需要 " + cost + " 金币、" + crystal + " 晶体");
            return;
        }
        this.data.coins -= cost;
        this.data.crystals -= crystal;
        if (type == 0) {
            this.data.power++;
        } else {
            VirusProfile virusProfile2 = this.data;
            if (type == 1) {
                virusProfile2.rate++;
            } else {
                int[] iArr = virusProfile2.weapon;
                iArr[weapon] = iArr[weapon] + 1;
            }
        }
        if (save()) {
            ScrollView previous = (ScrollView) this.menu.getParent();
            int position = previous.getScrollY();
            showMenu();
            ScrollView updated = (ScrollView) this.menu.getParent();
            updated.post(() -> updated.scrollTo(0,position));
            this.audio.play(19);
            LinearLayout linearLayout = this.root;
            StringBuilder sb = new StringBuilder();
            if (type == 0) {
                str = "火力";
            } else {
                str = type == 1 ? "射速" : VirusBalance.WEAPONS[weapon];
            }
            flare(linearLayout, sb.append(str).append("  Lv.").append(lv + 1).toString());
        }
    }

    public void gear() {
        String[] items = new String[3];
        for (int i = 0; i < 3; i++) {
            int set = this.data.equipped[i];
            items[i] = VirusGear.SLOTS[i] + "：" + (set < 0 ? "未装备" : VirusGear.SETS[set] + " · " + VirusBalance.RARITY[this.data.owned[VirusGear.index(i, set)]]);
        }
        new AlertDialog.Builder(this).setTitle("装备仓库").setItems(items, (dialogInterface, i2) -> chooseGearFromList(dialogInterface, i2)).setNeutralButton("定向制造", (dialogInterface, i2) -> openCrafting(dialogInterface, i2)).setPositiveButton("套装与联动", (dialogInterface, i2) -> showGearHelp(dialogInterface, i2)).show();
    }

    private void chooseGearFromList(DialogInterface d, int i) {
        gearSlot(i);
    }

    private void openCrafting(DialogInterface d, int w) {
        craftSlot();
    }

    private void showGearHelp(DialogInterface d, int w) {
        new AlertDialog.Builder(this).setTitle("构筑说明").setMessage("炮管：火力与暴击；引擎：射速与副炮冷却；装甲：护盾与无敌时长。\n烈焰2件+15%暴击，3件+25%火力；极光2件+15%射速，3件+20%冷却缩减；堡垒2件+1护盾，3件+2技能。\n双副炮均达到20级：散射+裂变=熔岩弹幕；电弧+冰冻=极光风暴；激光+黑洞=聚变奇点；炮台+飞刀=自动防御。").setPositiveButton("关闭", (DialogInterface.OnClickListener) null).show();
    }

    private void gearSlot(final int slot) {
        String[] items = new String[4];
        for (int set = 0; set < 3; set++) {
            int q = this.data.owned[VirusGear.index(slot, set)];
            items[set] = VirusGear.SETS[set] + " · " + (q < 0 ? "未拥有" : VirusBalance.RARITY[q]);
        }
        items[3] = "卸下";
        new AlertDialog.Builder(this).setTitle(VirusGear.SLOTS[slot]).setItems(items, (dialogInterface, i) -> equipGearFromList(slot, dialogInterface, i)).show();
    }

    private void equipGearFromList(int slot, DialogInterface d, int i) {
        if (i < 3 && this.data.owned[VirusGear.index(slot, i)] < 0) {
            toast("尚未拥有");
            return;
        }
        this.data.equipped[slot] = i == 3 ? -1 : i;
        save();
        showMenu();
    }

    private void craftSlot() {
        new AlertDialog.Builder(this).setTitle("定向制造：选择部位").setItems(VirusGear.SLOTS, (dialogInterface, i) -> chooseCraftSet(dialogInterface, i)).show();
    }

    private void chooseCraftSet(DialogInterface d, final int slot) {
        new AlertDialog.Builder(this).setTitle("选择套装（6核心→史诗）").setItems(VirusGear.SETS, (dialogInterface, i) -> craftGearInSet(slot, dialogInterface, i)).show();
    }

    private void craftGearInSet(int slot, DialogInterface a, int set) {
        if (this.data.cores < 6) {
            toast("需要6核心");
            return;
        }
        int idx = VirusGear.index(slot, set);
        if (this.data.owned[idx] >= 2) {
            toast("已有同级或更高品质");
            return;
        }
        this.data.cores -= 6;
        this.data.acquire(slot, set, 2);
        save();
        showMenu();
        rewardDialog("装备制造完成", VirusGear.SETS[set] + " · " + VirusGear.SLOTS[slot] + " · 史诗", 0, () -> VirusActivity.noopAfterCraft());
    }

    private static void noopAfterCraft() {
    }

    private void rewardDialog(String title, String message, int gold, final Runnable next) {
        this.audio.play(20);
        LinearLayout content = col();
        content.setPadding(Ui.dp(this, 16.0f), Ui.dp(this, 12.0f), Ui.dp(this, 16.0f), Ui.dp(this, 12.0f));
        label(content, message, 16, -1);
        final VirusRewardView animation = new VirusRewardView(this, gold, this.data.coins);
        content.addView(animation, new LinearLayout.LayoutParams(-1, Ui.dp(this, 160.0f)));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle(title).setView(content).setPositiveButton("确定", (dialogInterface, i) -> next.run()).create();
        dialog.setOnDismissListener((dialogInterface) -> animation.stop());
        dialog.show();
        animation.play();
    }

    public void shop() {
        final String[] items = new String[6];
        items[0] = "兑换补给：1000 金币 → 5 晶体";
        items[1] = "兑换核心：5 晶体 → 1 核心";
        items[2] = "定向装备：10 核心 → 传奇核心";
        items[3] = "补给箱：1000 金币（" + (this.data.randomRewards ? "公开随机" : "确定奖励") + "）";
        items[4] = "高级补给：10 核心（" + (this.data.randomRewards ? "公开随机" : "确定奖励") + "）";
        items[5] = this.sandbox ? "沙盒补给：免费 100万金币、100晶体、100核心" : "普通存档：无真实付费";
        String probabilities = "普通55% · 稀有28% · 史诗12% · 传奇4% · 神话1%\n连续29次未获传奇及以上，第30次必出传奇。当前 " + this.data.misses + "/30。重复装备保留最高品质并返还晶体。";
        new AlertDialog.Builder(this).setTitle("离线模拟商城").setMessage(probabilities).setPositiveButton("查看商品", (dialogInterface, i) -> showShopItems(items, dialogInterface, i)).setNegativeButton("关闭", (DialogInterface.OnClickListener) null).show();
    }

    private void pickShopItem(DialogInterface a, int i) {
        purchase(i);
    }

    private void showShopItems(String[] items, DialogInterface d, int w) {
        new AlertDialog.Builder(this).setTitle("虚拟货币商品").setItems(items, (dialogInterface, i) -> pickShopItem(dialogInterface, i)).setNegativeButton("关闭", (DialogInterface.OnClickListener) null).show();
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



    public void collection() {
        StringBuilder b = new StringBuilder("武器图鉴\n");
        for (int i = 1; i < VirusBalance.WEAPONS.length; i++) {
            b.append(this.data.stage >= VirusBalance.unlock(i) ? "✓ " : "🔒 ").append(VirusBalance.WEAPONS[i]).append(" · 第 ").append(VirusBalance.unlock(i)).append(" 关\n");
        }
        b.append("\n击杀成就：").append(this.data.kills).append("/1000\n通关成就：").append(this.data.clears).append("/30\n最高积分：").append(this.data.best);
        new AlertDialog.Builder(this).setTitle("图鉴与成就").setMessage(b.toString()).setPositiveButton("关闭", (DialogInterface.OnClickListener) null).show();
    }

    public void milestone() {
        int reached = this.data.milestones();
        if (reached <= this.data.claimed) {
            toast(this.data.claimed >= 30 ? "全部里程碑已领取" : "下一个里程碑：第 " + ((this.data.claimed + 1) * 5) + " 关");
            return;
        }
        int n = reached - this.data.claimed;
        this.data.claimed = reached;
        this.data.coins = VirusProfile.add(this.data.coins, n * 300);
        this.data.crystals = VirusProfile.add(this.data.crystals, n * 3);
        this.data.cores = VirusProfile.add(this.data.cores, n);
        save();
        showMenu();
        new AlertDialog.Builder(this).setTitle("里程碑奖励").setMessage("金币 +" + (n * 300) + " · 晶体 +" + (n * 3) + " · 核心 +" + n).setPositiveButton("领取完成", (DialogInterface.OnClickListener) null).show();
    }

    public void begin() {
        begin(false);
    }

    private int guideStatus() {
        return VirusGuide.status(guidePrefs.getInt("status", VirusGuide.NEW));
    }

    private void setGuideStatus(int value) {
        guidePrefs.edit().putInt("status", VirusGuide.status(value)).apply();
        if(!playing&&hangarRelayGuide!=null)hangarRelayGuide.setText(hangarGuideLabel());
    }

    private String hangarGuideLabel(){
        return "作战简报 · "+VirusStagePlan.plan(selectedStage,mode).waves.size()+" 波预览  ›";
    }

    private boolean guideHints() {
        return VirusGuide.hintsEnabled(guideStatus());
    }

    private void showGuideCenter() {
        if (overlay != null || playing) return;
        LinearLayout content = sheet(CYAN, true);
        Dialog dialog = overlay;
        label(content, "玩法与提示", 22, Ui.INK);
        addGuideBasics(content);
        label(content, guideHints()
                ? "自动教程提示已开启。关卡目标和危险预警始终保留。"
                : "已跳过全部自动教程提示。关卡目标和危险预警仍会显示。", 13, Ui.MUTED);
        btn(row(content), guideHints() ? "跳过全部提示" : "恢复自动提示", () -> {
            setGuideStatus(VirusGuide.setHints(guideStatus(), !guideHints()));
            dialog.dismiss();
        });
        LinearLayout actions = row(content);
        btn(actions, "关闭", dialog::dismiss);
        Ui.primary(btn(actions, "重置教程", () -> {
            setGuideStatus(VirusGuide.REPLAY_PENDING);
            dialog.dismiss();
            toast("下次出战重新显示教程，关卡与装备不变");
        }));
    }

    private void addGuideBasics(LinearLayout content) {
        label(content, "01  拖动躲避", 15, CYAN);
        label(content, "手指按住战斗区拖动，战机会跟着移动并自动射击。红圈或警戒线出现时，先移出危险区。", 15, Ui.INK);
        label(content, "02  留一手保命", 15, ICE);
        label(content, "修复、干扰、相位各自计数；治疗拖慢击破，护卫让连线目标无敌，爆裂体起圈时要闪开。", 15, Ui.INK);
        label(content, "03  解锁再试副炮", 15, GOLD);
        label(content, "自动副炮过关解锁；主动副武器用最右边的键，等冷却再用。回工坊可以换装。", 15, Ui.INK);
    }

    private void showFirstBriefing(boolean boost) {
        if (overlay != null && overlay.isShowing()) return;
        LinearLayout content = sheet(CYAN, true);
        Dialog dialog = overlay;
        label(content, "第 " + selectedStage + " 关  /  " + VirusBalance.MODES[mode], 13, CYAN);
        label(content, VirusStagePlan.plan(selectedStage,mode).name, 24, Ui.INK);
        addGuideBasics(content);
        Ui.primary(btn(row(content), "开始战斗", () -> {
            setGuideStatus(VirusGuide.SEEN);
            dialog.dismiss();
            beginRun(boost);
        }));
        btn(row(content), "跳过全部提示", () -> {
            setGuideStatus(VirusGuide.SKIPPED);
            dialog.dismiss();
            beginRun(boost);
        });
    }

    private void begin(boolean boost) {
        if (playing || (overlay != null && overlay.isShowing())) return;
        if (VirusGuide.shouldBriefBeforeLaunch(guideStatus(), sandbox, data.stage, data.clears)) {
            showFirstBriefing(boost);
            return;
        }
        beginRun(boost);
    }

    private void beginRun(boolean boost) {
        if (playing || isFinishing() || isDestroyed()) return;
        if (this.game != null) {
            this.game.release();
        }
        this.playing = true;
        this.paused = false;
        this.root = col();
        setContentView(this.root);
        LinearLayout top = row(this.root);
        btn(top, "‹ 工坊", () -> onBackPressed());
        this.combatTitle = text(VirusBalance.title(this.selectedStage) + " · " + VirusBalance.MODES[this.mode], 14, -854529, true);
        this.combatTitle.setGravity(17);
        this.combatTitle.setMaxLines(2);
        if (Build.VERSION.SDK_INT >= 26) this.combatTitle.setAutoSizeTextTypeUniformWithConfiguration(10,14,1,2);
        top.addView(this.combatTitle, new LinearLayout.LayoutParams(0, -1, 2.0f));
        this.pause = btn(top, "暂停", () -> pauseMenu());
        this.game = new VirusView(this, (virusView) -> finished(virusView), this.audio, this.data.prefs.getBoolean("rasterPack", true));
        this.game.setDisplayDensity(getResources().getDisplayMetrics().density);
        this.game.skipMotion(!motion());
        this.game.setHaptics(hapticsPreference());
        this.game.setMissionHints(guideHints());
        this.game.setShipSkin(this.data.prefs.getInt("shipSkin", 0));
        this.root.addView(this.game, new LinearLayout.LayoutParams(-1, 0, 1.0f));
        this.skillRow = row(this.root);
        this.skills = new Button[]{btn(this.skillRow, "修复", () -> skill(0)), btn(this.skillRow, "干扰", () -> skill(1)), btn(this.skillRow, "相位", () -> skill(2)), btn(this.skillRow, "副武器",this::fireReserve)};
        int[] icons = {R.drawable.virus_fx_fire, R.drawable.virus_fx_wing, R.drawable.virus_fx_shield};
        for (int i = 0; i < 3; i++) {
            Drawable icon = getDrawable(icons[i]);
            icon.setBounds(0, 0, dp(21.0f), dp(21.0f));
            this.skills[i].setCompoundDrawablesRelative(icon, null, null, null);
            int color=i==0?0xffffaa74:i==1?0xffc1b0ff:0xff71f4ed;
            this.skills[i].setTextColor(new android.content.res.ColorStateList(
                    new int[][]{new int[]{-android.R.attr.state_enabled},new int[]{}}, new int[]{0xff667590,color}));
            this.skills[i].setBackground(Ui.ripple(this,0xff111d35,(color&0xffffff)|0x77000000,14));
        }
        this.game.setRelayListener(this::updateRelayTitle);
        this.game.setSkillListener((i2) -> updateSkillControls(i2));
        this.game.model.rebuilt=true;
        this.game.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        this.game.start(this.selectedStage, this.data.power, this.data.rate, this.data.side, this.data.weapon[this.data.side]);
        this.game.model.configure(this.mode, this.data.side2, this.data.weapon[this.data.side2], this.data.bonus(), this.data.assist && this.data.failures >= 3);
        this.game.model.equip(this.data.stats());
        this.game.model.loadout.begin(reserveChoice(),Math.max(0,this.game.model.maxSkills-3));
        this.game.preparePresentation();
        this.run = new VirusRun(this.game.model);
        showEntryTitle();
        if (boost) {
            this.game.model.boost = 8.0f;
            this.game.model.effect(1, 180.0f, 535.0f, 210.0f, 0.72f, CYAN);
            this.game.model.boostSerial++;
            flare(this.root, "火力 ×2   ·   8秒");
        }
        refreshSkills();
    }

    /** The title uses the existing header, so no overlay can steal touches or cover warnings. */
    private void showEntryTitle() {
        final VirusView owner = game;
        final TextView title = combatTitle;
        briefingTitleOwner = owner;
        VirusStagePlan p=game.model.plan;
        String entry="第 "+selectedStage+" 关  /  "+p.name+"\n首波 · "+p.waves.get(0).name;
        title.setText(entry);
        title.setTextColor(selectedStage % 5 == 0 ? GOLD : VirusOrbit.LIGHT[VirusOrbit.chapter(selectedStage)]);
        if (motion()) {
            title.setAlpha(.35f);
            title.setTranslationX(dp(-10));
            title.animate().alpha(1f).translationX(0).setDuration(235).start();
        }
        title.postDelayed(() -> {
            if (game != owner || combatTitle != title || briefingTitleOwner != owner) return;
            briefingTitleOwner = null;
            updateRelayTitle();
        }, 1150);
    }

    private void updateRelayTitle() {
        if(game==null||combatTitle==null)return;
        if (briefingTitleOwner == game) {
            // Let the nonblocking title breathe during the safe Normal launch.
            // In other modes live objectives still get priority.
            if (!game.model.relay.open || (game.model.mode==VirusBalance.NORMAL && game.model.spawned==0)) return;
            briefingTitleOwner = null;
            combatTitle.animate().cancel();
            combatTitle.setAlpha(1f);
            combatTitle.setTranslationX(0);
        }
        VirusModel m=game.model;
        VirusRelay relay=m.relay;
        int kind=VirusRelay.task(m.level,m.wave());
        String message=VirusRelay.HINTS[kind].replace("，","\n").replace("拖动穿门：橙色散射\n青色加盾","拖动穿门\n橙色散射 · 青色加盾");
        int ink=VirusRelay.COLORS[kind];
        if(relay.wave==m.wave()&&!relay.open&&relay.lastReward>=0){
            message=VirusRelay.REWARDS[relay.lastReward]+" · 支援 "+relay.stageSuccess+"/"+m.waveCount();
            ink=CYAN;
        }
        if (!guideHints() && !relay.open && !(relay.wave == m.wave() && relay.lastReward >= 0)) {
            message = "第 " + m.level + " 关  /  " + VirusBalance.title(m.level);
            ink = Ui.INK;
        }
        combatTitle.setText(message);
        combatTitle.setTextColor(ink);
    }

    private void fireBoost() {
        skill(0);
    }

    private void rateBoost() {
        skill(1);
    }

    private void shieldBoost() {
        skill(2);
    }

    private void updateSkillControls(int n) {
        refreshSkills();
    }

    private boolean hapticsPreference() {
        return this.data.prefs.getBoolean("haptics", true);
    }

    /** A live accessibility preference: no economy, progress, audio or motion writes. */
    private void setHapticsPreference(boolean on) {
        this.data.prefs.edit().putBoolean("haptics", on).apply();
        if (this.game != null) this.game.setHaptics(on);
    }

    private void flare(ViewGroup anchor, String message) {
        VirusFlare.launch(anchor, message, motion());
        if (hapticsPreference()) {
            anchor.performHapticFeedback(4);
        }
    }

    private void skill(int i) {
        if (!this.playing || this.paused || this.game == null || this.game.isPreparing()) {
            return;
        }
        this.game.model.loadout.use(this.game.model,i);
        refreshSkills();
    }

    private void fireReserve(){
        if(!playing||paused||game==null||game.isPreparing()) return;
        game.model.loadout.fireReserve(game.model);
        refreshSkills();
    }

    private LinearLayout sheet(int tint, boolean canDismiss) {
        final Dialog dialog = new Dialog(this);
        this.overlay = dialog;
        dialog.requestWindowFeature(1);
        dialog.setCancelable(canDismiss);
        dialog.setCanceledOnTouchOutside(canDismiss);
        ScrollView scroll = new ScrollView(this);
        LinearLayout content = col();
        content.setPadding(dp(14.0f), dp(12.0f), dp(14.0f), dp(14.0f));
        content.setBackground(Ui.gradient(this, -14996920, -15854038, tint, 20.0f));
        scroll.addView(content);
        dialog.setContentView(scroll);
        dialog.setOnDismissListener((dialogInterface) -> onSheetDismiss(dialog, dialogInterface));
        dialog.show();
        Window w = dialog.getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(0));
            w.setLayout(Math.min(dp(430.0f), getResources().getDisplayMetrics().widthPixels - dp(24.0f)), -2);
        }
        return content;
    }

    private void onSheetDismiss(Dialog dialog, DialogInterface d) {
        if (this.overlay == dialog) {
            this.overlay = null;
        }
    }

    public void pauseMenu() {
        if (!this.playing || this.game == null || this.overlay != null || this.game.model.state != 1) {
            return;
        }
        if (!this.paused) pauseGame();
        LinearLayout content = sheet(ICE, false);
        final Dialog dialog = this.overlay;
        VirusModel fighting=game.model;
        VirusStagePlan.Wave wave=fighting.plan.waves.get(fighting.wave()-1);
        label(content,"第 "+fighting.level+" 关 · "+fighting.plan.name,22,Ui.INK);
        label(content,"第 "+fighting.wave()+" / "+fighting.waveCount()+" 波 · "+wave.name,15,ICE);
        label(content,"剩余 / 总血量 "+VirusRebuildHud.compact(fighting.remainingHp())+" / "
                +VirusRebuildHud.compact(fighting.stageHp()),14,Ui.MUTED);
        if(guideHints()) label(content,wave.hint,14,GOLD);
        label(content, "返回工坊会先确认；当前战斗仍保留。", 12, -5259560);
        LinearLayout actions = row(content);
        btn(actions, "返回工坊", () -> leavePausedGame(dialog));
        btn(actions, this.mode == VirusBalance.ENDLESS ? "重打无尽" : "重打本关", () -> confirmPausedRetry(dialog));
        Ui.primary(btn(row(content), "继续战斗", () -> resumePausedGame(dialog)));
        addQuietPauseControls(content, dialog);
        dialog.setOnKeyListener((dialogInterface, i, keyEvent) -> onPauseKey(dialog, dialogInterface, i, keyEvent));
    }


    /** Accessibility preferences apply to the paused run without changing its progression. */
    private void addQuietPauseControls(LinearLayout content, Dialog dialog) {
        final VirusView pausedView = this.game;
        section(content, "声音与动效");
        LinearLayout controls = new LinearLayout(this);
        controls.setOrientation(LinearLayout.HORIZONTAL);
        content.addView(controls, new LinearLayout.LayoutParams(-1, -2));
        addQuietPauseCheckbox(controls, dialog, pausedView, "游戏音效",
                this.data.prefs.getBoolean("sound", true), on -> {
                    this.data.prefs.edit().putBoolean("sound", on).apply();
                    applyAudio();
                });
        addQuietPauseCheckbox(controls, dialog, pausedView, "游戏震动",
                hapticsPreference(), this::setHapticsPreference);
        addQuietPauseCheckbox(controls, dialog, pausedView, "简化动效",
                this.data.prefs.getBoolean("lessMotion", false), on -> {
                    this.data.prefs.edit().putBoolean("lessMotion", on).apply();
                    // motion() still respects the Android animator setting.
                    pausedView.skipMotion(!motion());
                    pausedView.invalidate();
                });
    }

    private void addQuietPauseCheckbox(LinearLayout controls, Dialog dialog, VirusView pausedView,
            String title, boolean checked, java.util.function.Consumer<Boolean> change) {
        android.widget.CheckBox toggle = new android.widget.CheckBox(this);
        toggle.setText(title);
        toggle.setTextSize(13f);
        toggle.setTextColor(-854529);
        toggle.setMinHeight(dp(48f));
        toggle.setSoundEffectsEnabled(false);
        toggle.setHapticFeedbackEnabled(false);
        toggle.setChecked(checked);
        controls.addView(toggle, new LinearLayout.LayoutParams(0, -2, 1f));
        toggle.setOnCheckedChangeListener((button, on) -> {
            if (this.playing && this.paused && this.game == pausedView
                    && this.overlay == dialog && dialog.isShowing()) {
                change.accept(on);
            }
        });
    }

    private void leavePausedGame(Dialog dialog) {
        new AlertDialog.Builder(this).setTitle("放弃本局并回工坊？")
                .setMessage("未结算的战果会丢失。取消后仍可继续战斗。")
                .setNegativeButton("继续暂停", null)
                .setPositiveButton("放弃本局", (status, which) -> {
                    if(this.overlay!=dialog||!this.paused)return;
                    dialog.dismiss();
                    showMenu();
                }).show();
    }

    private boolean canRetryPausedRun(Dialog pauseDialog, VirusView owner) {
        return owner != null && this.game == owner && this.overlay == pauseDialog
                && pauseDialog != null && pauseDialog.isShowing()
                && this.playing && this.paused && owner.model.state == VirusModel.RUNNING
                && !isFinishing() && !isDestroyed();
    }

    private void confirmPausedRetry(Dialog pauseDialog) {
        VirusView owner = this.game;
        if (!canRetryPausedRun(pauseDialog, owner)) return;
        boolean endless = this.mode == VirusBalance.ENDLESS;
        String title = endless ? "重打本次无尽？" : "重打第 " + this.selectedStage + " 关？";
        String stage = endless ? "会从本次无尽的起点（第 " + this.selectedStage + " 关）重新开始。"
                : "难度和装备保持不变。";
        new AlertDialog.Builder(this).setTitle(title)
                .setMessage(stage + "本局未结算的战果会丢失；已保存的关卡、金币和装备不变。")
                .setNegativeButton("继续暂停", null)
                .setPositiveButton("重打", (dialogInterface, which) -> {
                    if (!canRetryPausedRun(pauseDialog, owner)) return;
                    pauseDialog.dismiss();
                    this.playing = false;
                    beginRun(false); // New attempt; never reuse the previous one-time opening boost.
                }).show();
    }

    private void resumePausedGame(Dialog dialog) {
        dialog.dismiss();
        resumeGame();
    }

    private boolean onPauseKey(Dialog dialog, DialogInterface d, int key, KeyEvent e) {
        if (key != 4) {
            return false;
        }
        if (e.getAction() == 1) {
            dialog.dismiss();
            resumeGame();
        }
        return true;
    }

    private void pauseGame() {
        this.paused = true;
        this.game.suspend(true);
        this.audio.pause();
        this.pause.setText("继续");
        refreshSkills();
    }

    private void resumeGame() {
        if (!this.playing || this.game == null) {
            return;
        }
        this.paused = false;
        if(this.game.model.state==VirusModel.RUNNING){
            this.game.prepareResume();
            this.audio.resumeBattle();
        }else this.game.suspend(false);
        this.pause.setText("暂停");
        refreshSkills();
    }

    public void finished(final VirusView source) {
        if (!this.playing || this.game != source || isFinishing() || isDestroyed()) {
            return;
        }
        if (this.run.canRescue()) {
            this.paused = true;
            source.suspend(true);
            refreshSkills();
            LinearLayout content = sheet(GOLD, false);
            final Dialog dialog = this.overlay;
            label(content, source.model.damageSummary(), 25, -854529);
            if(guideHints()&&!source.model.damageHint().isEmpty())label(content,source.model.damageHint(),13,ICE);
            label(content, "已击破 " + source.model.kills + " 只    ·    最高 " + source.model.peakCombo + " 连击", 14, ICE);
            label(content, "原地复活  /  本局仅一次", 16, GOLD);
            label(content, "保留战果，恢复 1 层护盾，获得 4 秒无敌和 3 秒双倍射速。", 14, -854529);
            Ui.primary(btn(row(content), "▶ 模拟广告复活", () -> reviveGame(source, dialog)));
            btn(row(content), "结束本局", () -> endLostGame(source, dialog));
            return;
        }
        settle();
    }

    private void reviveGame(VirusView source, Dialog dialog) {
        if (this.game != source || this.overlay != dialog || !this.run.revive()) {
            return;
        }
        dialog.dismiss();
        this.audio.play(18);
        source.relaunch();
        resumeGame();
        flare(this.root, "复活   ·   无敌 4秒");
    }

    private void endLostGame(VirusView source, Dialog dialog) {
        if (this.game != source || !this.run.canRescue()) {
            return;
        }
        dialog.dismiss();
        settle();
    }

    private void settle() {
        if (!playing || !run.settle()) return;
        VirusModel m = run.model;
        boolean win = m.state == VirusModel.WON;
        playing = false;
        int cleared = selectedStage, priorCoins = data.coins;
        String loot = "";
        data.coins = VirusProfile.add(data.coins, run.reward());
        data.best = Math.max(data.best, m.score);
        data.kills = VirusProfile.add(data.kills, m.kills);
        if (mode == VirusBalance.ENDLESS) {
            data.record = Math.max(data.record, m.level);
            data.crystals = VirusProfile.add(data.crystals, m.endlessCleared);
        }
        if (win && mode != VirusBalance.ENDLESS && selectedStage % 5 == 0) {
            int slot = (selectedStage / 5 - 1) % 3;
            int set = ((selectedStage / 5 - 1) / 3) % 3;
            int quality = Math.min(4, selectedStage / 25);
            boolean fresh = data.acquire(slot, set, quality) == 1;
            loot = VirusGear.SETS[set] + " · " + VirusGear.SLOTS[slot] + (fresh ? " 已入库" : " 重复，转为晶体");
        }
        if (win) {
            data.recordStars(mode, selectedStage, run.stars());
            data.clears = VirusProfile.add(data.clears, 1);
            data.failures = 0;
            data.crystals = VirusProfile.add(data.crystals, selectedStage % 5 == 0 ? 3 : 1);
            if (selectedStage % 5 == 0) data.cores = VirusProfile.add(data.cores, 1);
            if (mode != VirusBalance.ENDLESS && selectedStage == data.stage && data.stage < VirusBalance.MAX_STAGE) {
                data.stage++;
                for (int w = 1; w < VirusBalance.WEAPONS.length; w++) {
                    if (VirusBalance.unlock(w) != data.stage) continue;
                    boolean fitted = data.side == 0 || data.side2 == 0;
                    if (data.side == 0) data.side = w;
                    else if (data.side2 == 0) data.side2 = w;
                    loot += (loot.isEmpty() ? "" : "\n") + VirusBalance.WEAPONS[w] + (fitted ? " 已自动装配" : " 已解锁");
                    if (guideHints()) loot += "\n" + VirusGuide.detailForWeapon(w);
                }
            }
        } else {
            data.failures = VirusProfile.add(data.failures, 1);
        }
        int gained = data.coins - priorCoins;
        if (!save()) { showMenu(); return; }
        if (win && mode != VirusBalance.ENDLESS) selectedStage = Math.min(data.stage, selectedStage + 1);
        showMenu();
        showResult(run, win, cleared, gained, loot);
    }

    private void showResult(VirusRun ticket, boolean win, int cleared, int reward, String loot) {
        VirusModel m = ticket.model;
        LinearLayout content = sheet(win ? CYAN : 0xFFEB8B8B, true);
        Dialog dialog = overlay;
        boolean last = win && cleared == VirusBalance.MAX_STAGE;
        label(content, "第 " + m.level + " 关  /  " + VirusBalance.MODES[mode], 12, win ? CYAN : 0xFFFFAEB8);
        label(content, last ? "全境净化" : win ? "航道已清空" : "挑战结束", 25, Ui.INK);
        LinearLayout statRow = new LinearLayout(this);
        content.addView(statRow);
        wallet(statRow, "击破", m.kills, CYAN);
        wallet(statRow, "最高连击", m.peakCombo, GOLD);
        wallet(statRow, "积分", m.score, 0xFFCBBEFF);
        if(m.relay.success>0)label(content, "波次支援 "+m.relay.success+(mode==VirusBalance.ENDLESS?" 次":" / 3")
                +"    金币 +"+m.relay.gold+"（已计入）",13,GOLD);
        if (mode == VirusBalance.ENDLESS) label(content, "完成 " + m.endlessCleared + " 波", 12, Ui.MUTED);
        if (!loot.isEmpty()) label(content, loot, 14, CYAN);
        if (win) label(content, cleared % 5 == 0 ? "晶体 +3   ·   核心 +1" : "晶体 +1", 13, ICE);
        else{
            if(m.lastDamage!=VirusModel.DAMAGE_UNKNOWN)label(content,m.damageSummary(),14,ICE);
            if(guideHints()&&!m.damageHint().isEmpty())label(content,m.damageHint(),13,Ui.MUTED);
        }
        if (win && mode != VirusBalance.ENDLESS && selectedStage > cleared) {
            addNextStageCard(content, selectedStage);
        }
        VirusRewardView anim = new VirusRewardView(this, reward, data.coins);
        anim.setStars(ticket.stars());
        LinearLayout.LayoutParams panel = new LinearLayout.LayoutParams(-1, dp(win ? 123 : 102));
        panel.topMargin = dp(8);
        content.addView(anim, panel);
        if (win && (data.power < 100 || data.rate < 100 || data.coins < Integer.MAX_VALUE)) {
            TextView note = text("▶ 模拟广告   /   任选一项，立即到账", 13, GOLD, true);
            note.setPadding(dp(6), dp(10), 0, dp(5));
            content.addView(note);
            LinearLayout options = row(content);
            String[] names = {"火力 +1", "射速 +1", Integer.MAX_VALUE - data.coins < ticket.reward() ? "金币补满" : "金币 ×2"};
            boolean[] enabled = {data.power < 100, data.rate < 100, data.coins < Integer.MAX_VALUE};
            for (int i = 0; i < names.length; i++) {
                final int choice = i;
                Button extra = btn(options, names[i], () -> claimExtra(dialog, ticket, choice, options, names, note, anim, content, reward, panel));
                extra.setTextColor(GOLD);
                extra.setEnabled(enabled[i]);
            }
        }
        LinearLayout actions = row(content);
        btn(actions, "返回工坊", dialog::dismiss);
        Ui.primary(btn(actions, last ? "再战终章" : win ? "下一关  ›" : "再次挑战", () -> {
            dialog.dismiss();
            begin();
        }));
        if (motion()) anim.play(); else anim.finishReveal();
    }

    private void addNextStageCard(LinearLayout content, int level) {
        LinearLayout card = col();
        card.setPadding(dp(12), dp(5), dp(12), dp(7));
        int accent = level % 5 == 0 ? GOLD : CYAN;
        card.setBackground(Ui.gradient(this, 0xff152744, 0xff111a30, accent, 12));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(8);
        content.addView(card, p);
        VirusStagePlan next=VirusStagePlan.plan(level,mode);
        label(card, "下一关 · " + level + (level % 5 == 0 ? "   /   首领战" : ""), 12, accent);
        label(card,next.name,17,Ui.INK);
        label(card,"首波 · "+next.waves.get(0).name,13,VirusOrbit.LIGHT[VirusOrbit.chapter(level)]);
        if(guideHints())label(card,next.hint,14,Ui.MUTED);
        if (motion()) {
            card.setTranslationX(dp(13));
            card.setAlpha(0f);
            card.animate().alpha(1f).translationX(0).setDuration(260).start();
        }
    }

    private void claimExtra(Dialog dialog, VirusRun ticket, int choice, LinearLayout options, String[] names,
                            TextView note, VirusRewardView anim, LinearLayout content, int reward, LinearLayout.LayoutParams panel) {
        if (!dialog.isShowing() || run != ticket || playing || !ticket.claim(choice, data)) return;
        options.setVisibility(View.GONE);
        if (!save()) {
            dialog.dismiss();
            showMenu();
            return;
        }
        String result = choice == 0 ? "火力 Lv." + data.power : choice == 1 ? "射速 Lv." + data.rate : names[2];
        note.setText("已获得   /   " + result);
        audio.play(choice == 2 ? 20 : 19);
        if (choice == 2) {
            anim.stop();
            int idx = content.indexOfChild(anim);
            content.removeView(anim);
            VirusRewardView doubled = new VirusRewardView(this, data.coins - (anim.balance() - reward), data.coins);
            doubled.setStars(ticket.stars());
            content.addView(doubled, idx, panel);
            if (motion()) doubled.play(); else doubled.finishReveal();
        }
        showMenu();
        flare(content, result);
    }

    public void settings() {
        String[] labels = {"游戏震动", "游戏声音总开关", "随机补给箱（关闭后固定奖励）", "连续失败辅助护盾", "战斗美术素材包（敌人、飞船、武器、战场）", "简化动效", "跳过全部自动教程提示"};
        boolean[] checked = {hapticsPreference(), this.data.prefs.getBoolean("sound", true), this.data.randomRewards, this.data.assist, this.data.prefs.getBoolean("rasterPack", true), this.data.prefs.getBoolean("lessMotion", false), !guideHints()};
        new AlertDialog.Builder(this).setTitle("游戏设置").setMultiChoiceItems(labels, checked, (dialogInterface, i, z) -> toggleSetting(dialogInterface, i, z)).setNeutralButton("音量与试听", (dialogInterface, i) -> openVolumeSetting(dialogInterface, i)).setPositiveButton("关闭", (dialogInterface, i) -> saveSettings(dialogInterface, i)).show();
    }

    private void toggleSetting(DialogInterface d, int i, boolean on) {
        if (i == 6) {
            setGuideStatus(VirusGuide.setHints(guideStatus(), !on));
            return; // Tutorial preferences must not write campaign data.
        }
        if (i == 0) {
            setHapticsPreference(on);
            return;
        }
        if (i == 1) {
            this.data.prefs.edit().putBoolean("sound", on).apply();
            applyAudio();
        }
        if (i == 2) {
            this.data.randomRewards = on;
        }
        if (i == 3) {
            this.data.assist = on;
        }
        if (i == 4) {
            this.data.prefs.edit().putBoolean("rasterPack", on).apply();
        }
        if (i == 5) {
            this.data.prefs.edit().putBoolean("lessMotion", on).apply();
        }
        save();
    }

    private void openVolumeSetting(DialogInterface d, int w) {
        audioSettings();
    }

    private void saveSettings(DialogInterface d, int w) {
        if (this.playing) {
            return;
        }
        showMenu();
    }

    private void audioSettings() {
        LinearLayout content = col();
        label(content, "音效音量", 16, -1);
        SeekBar seek = new SeekBar(this);
        seek.setMax(100);
        seek.setProgress(this.data.prefs.getInt("soundVolume", 75));
        content.addView(seek);
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar s, int n, boolean user) {
                if (user) {
                    VirusActivity.this.data.prefs.edit().putInt("soundVolume", n).apply();
                    VirusActivity.this.applyAudio();
                }
            }
            @Override
            public void onStartTrackingTouch(SeekBar s) {
            }
            @Override
            public void onStopTrackingTouch(SeekBar s) {
                VirusActivity.this.audio.play(2);
            }
        });
        label(content, "战场配乐音量 · 滑到 0 可只听音效", 16, -1);
        SeekBar music = new SeekBar(this);
        music.setMax(100);
        music.setProgress(data.prefs.getInt("musicVolume", VirusScoreCatalog.DEFAULT_VOLUME));
        content.addView(music);
        music.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar s, int n, boolean user) {
                if(user){
                    data.prefs.edit().putInt("musicVolume", n).apply();
                    applyAudio();
                }
            }
            @Override public void onStartTrackingTouch(SeekBar s) {}
            @Override public void onStopTrackingTouch(SeekBar s) {}
        });
        new AlertDialog.Builder(this).setTitle("声音设置").setView(content).setNeutralButton("逐个试听音效", (dialogInterface, i) -> listSounds(dialogInterface, i)).setPositiveButton("完成", (DialogInterface.OnClickListener) null).show();
    }

    private void previewSound(DialogInterface x, int i) {
        this.audio.play(i);
    }

    private void listSounds(DialogInterface d, int w) {
        new AlertDialog.Builder(this).setTitle("音效资源包").setItems(VirusAudio.LABELS, (dialogInterface, i) -> previewSound(dialogInterface, i)).show();
    }
    @Override
    protected void onPause() {
        VirusArchiveBriefings.close(this);
        if (this.playing && !this.paused) {
            pauseGame();
        }
        if (this.audio != null) {
            this.audio.pause();
        }
        super.onPause();
    }
    @Override
    protected void onResume() {
        super.onResume();
        // A paused defeat/victory transition must also finish on foregrounding.
        if (!this.playing || !this.paused || this.overlay != null || this.game == null) {
            return;
        }
        if(this.game.model.state==VirusModel.RUNNING)pauseMenu();
        else resumeGame();
    }
    @Override
    protected void onSaveInstanceState(Bundle out) {
        out.putBoolean("sandbox", this.sandbox);
        super.onSaveInstanceState(out);
    }
    @Override
    protected void onDestroy() {
        if (this.overlay != null) {
            this.overlay.dismiss();
        }
        if (this.game != null) {
            this.game.release();
        }
        if (this.audio != null) {
            this.audio.release();
        }
        super.onDestroy();
    }
    @Override
    public void onBackPressed() {
        if (!this.playing) {
            finish();
            return;
        }
        pauseMenu();
    }
}
