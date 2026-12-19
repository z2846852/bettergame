package com.z2846852.better;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Bundle;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Four gameplay modes. Device rotation and gyro are actual platform sensors,
 * with explicit fallback if unavailable. Joysticks are separate touch views. */
public final class DemoActivity extends Activity implements SensorEventListener {
    private Game3DView gl;
    private Physics2DView physics;
    private Arcade2DView arcade;
    private BackroomsAudio audio;
    private ExplorationCueAudio explorationAudio;
    private MergeAudio mergeAudio;
    private Button mergeAction;
    private boolean mergeTrialDialog;
    private boolean mergeSoundEnabled=true;
    private SensorManager sensors;
    private Sensor tiltSensor,gyroSensor;
    private String mode;
    private boolean paused=false,sensorActive=false;
    private long lastGyroNs=0;
    private Button pauseButton;
    private TextView detail;
    private Vibrator vibrator;
    private boolean hapticsEnabled=true,hasHapticHardware=false;
    private MazeMapView mapOverlay;
    private FrameLayout rootContainer;
    private Button mapButton;
    private boolean mapExpanded=false;
    private long lastCombatBuzz=0;
    private boolean orientationEnabled=true;
    private float smoothedTilt=0;
    private int statusCounter=0;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().setStatusBarColor(Ui.BG);
        getWindow().setNavigationBarColor(Ui.BG);
        mode=getIntent().getStringExtra("mode");if(mode==null)mode="physics";
        sensors=(SensorManager)getSystemService(Context.SENSOR_SERVICE);
        if(sensors!=null){
            tiltSensor=sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            if(tiltSensor==null)tiltSensor=sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            gyroSensor=sensors.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        }
        vibrator=(Vibrator)getSystemService(Context.VIBRATOR_SERVICE);
        hasHapticHardware=vibrator!=null && vibrator.hasVibrator();
        hapticsEnabled=getPreferences(0).getBoolean("haptics",true);
        FrameLayout root=new FrameLayout(this);
        rootContainer=root;
        root.setBackgroundColor(Ui.BG);setContentView(root);
        if(mode.equals("maze")||mode.equals("orbit")){
            gl=new Game3DView(this,mode.equals("maze"));
            root.addView(gl,new FrameLayout.LayoutParams(-1,-1));
        }else if(mode.equals("arcade")){
            arcade=new Arcade2DView(this);
            root.addView(arcade,new FrameLayout.LayoutParams(-1,-1));
        }else{
            mergeSoundEnabled=getPreferences(0).getBoolean("merge_sounds",true);
            physics=new Physics2DView(this);
            root.addView(physics,new FrameLayout.LayoutParams(-1,-1));
        }
        LinearLayout top=new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(Ui.dp(this,8),Ui.dp(this,5),Ui.dp(this,8),Ui.dp(this,5));
        Ui.chrome(top);
        FrameLayout.LayoutParams header=new FrameLayout.LayoutParams(-1,Ui.dp(this,60),Gravity.TOP);
        header.setMargins(Ui.dp(this,9),Ui.dp(this,9),Ui.dp(this,9),0);
        root.addView(top,header);
        Button back=Ui.button(this,"‹",0xFF28465F);
        top.addView(back,new LinearLayout.LayoutParams(Ui.dp(this,43),Ui.dp(this,43)));
        back.setOnClickListener(v->finish());
        String title=mode.equals("maze")?"后室逃脱":mode.equals("orbit")?"无垠宇宙":
                mode.equals("arcade")?"雷电弹幕":"1024 合成球";
        TextView heading=Ui.text(this,title,16,Color.WHITE);
        heading.setTypeface(null,1);heading.setGravity(Gravity.CENTER);
        top.addView(heading,new LinearLayout.LayoutParams(0,-1,1));
        if(mode.equals("maze")){
            mapButton=Ui.button(this,"地图",0xFF335763);
            top.addView(mapButton,new LinearLayout.LayoutParams(
                    Ui.dp(this,54),Ui.dp(this,43)));
            mapButton.setOnClickListener(v->toggleMap());
        }
        if(physics!=null){
            Button trials=Ui.button(this,"玩法",0xFF285F66);
            top.addView(trials,new LinearLayout.LayoutParams(Ui.dp(this,61),Ui.dp(this,43)));
            trials.setOnClickListener(v->showMergeTrials());
        }
        pauseButton=Ui.button(this,"暂停",0xFF25495C);
        top.addView(pauseButton,new LinearLayout.LayoutParams(Ui.dp(this,65),Ui.dp(this,43)));
        pauseButton.setOnClickListener(v->togglePause());

        LinearLayout bottom=new LinearLayout(this);
        bottom.setGravity(Gravity.CENTER);
        bottom.setOrientation(LinearLayout.VERTICAL);
        bottom.setPadding(Ui.dp(this,8),Ui.dp(this,7),Ui.dp(this,8),Ui.dp(this,7));
        Ui.chrome(bottom);
        // Two 114dp joysticks plus 33dp hint + 55dp buttons + padding need 216dp.
        int height=mode.equals("maze")?228:mode.equals("physics")?185:mode.equals("orbit")?165:128;
        FrameLayout.LayoutParams ctl=new FrameLayout.LayoutParams(-1,Ui.dp(this,height),Gravity.BOTTOM);
        ctl.setMargins(Ui.dp(this,10),0,Ui.dp(this,10),Ui.dp(this,12));
        root.addView(bottom,ctl);
        if(mode.equals("maze"))mazeControls(bottom);
        else if(mode.equals("orbit"))orbitControls(bottom);
        else if(mode.equals("arcade"))arcadeControls(bottom);
        else physicsControls(bottom);
        if(mode.equals("maze")){
            audio=new BackroomsAudio();
            mapOverlay=new MazeMapView(this,gl);
            // Persistent small live map, expandable over the 3D scene.
            FrameLayout.LayoutParams mapParams=mapLayout();
            root.addView(mapOverlay,mapParams);
            mapOverlay.setOnClickListener(v->toggleMap());
        }
        if(physics!=null){
            mergeAudio=new MergeAudio(this);
            mergeAudio.setEnabled(mergeSoundEnabled);
            physics.setMergeListener(new Physics2DView.MergeListener(){
                @Override public void onMerge(int value,int combo){
                    int ms=value>=256?42:value>=64?26:14;
                    vibrateFeedback(ms,combo>=3?170:95,false);
                    if(mergeAudio!=null)mergeAudio.merge(value,combo);
                }
                @Override public void onSpecial(int kind){
                    vibrateFeedback(kind==2?100:43,210,false);
                    if(mergeAudio!=null)mergeAudio.special();
                }
                @Override public void onTrialChanged(){syncMergeControls();}
                @Override public void onTrialFinished(int id,boolean won,int shots){
                    if(won){
                        String key="merge_trial_best_"+id;
                        int old=getPreferences(0).getInt(key,Integer.MAX_VALUE);
                        if(shots<old)getPreferences(0).edit().putInt(key,shots).apply();
                    }
                    if(mergeAudio!=null)mergeAudio.trialFinished(won);
                    if(won)vibrateFeedback(45,138,false);
                }
            });
        }
        if(arcade!=null)
            arcade.setCombatListener((killed,playerHit,power)->{
                if(playerHit)vibrateFeedback(55,190,true);
                else if(killed)vibrateFeedback(power>100?75:27,145,true);
                else vibrateFeedback(9,80,true);
            });
    }
    private void instructions(LinearLayout parent,String message){
        detail=Ui.text(this,message,12,Ui.MUTED);
        detail.setGravity(Gravity.CENTER);
        parent.addView(detail,new LinearLayout.LayoutParams(-1,Ui.dp(this,33)));
    }
    private void controls(LinearLayout parent,Button... buttons){
        LinearLayout bar=new LinearLayout(this);
        bar.setGravity(Gravity.CENTER);
        parent.addView(bar,new LinearLayout.LayoutParams(-1,Ui.dp(this,55)));
        for(Button b:buttons){
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,Ui.dp(this,47),1);
            lp.setMargins(Ui.dp(this,3),0,Ui.dp(this,3),0);
            bar.addView(b,lp);
        }
    }
    private void physicsControls(LinearLayout p){
        instructions(p,"短按一球、长按连投 · 障碍从上方掉落 · 连续越界 5 秒失败");
        Button drop=Ui.button(this,"投放",0xFF257A79);
        Button sensor=Ui.button(this,tiltSensor!=null?"倾斜：开":"无姿态传感器",0xFF365774);
        Button reset=Ui.button(this,"重置",0xFF365774);
        Button haptic=hapticButton();
        Button obstacles=Ui.button(this,"障碍设置",0xFF644E77);
        mergeAction=obstacles;
        sensor.setEnabled(tiltSensor!=null);
        Button sound=Ui.button(this,
                mergeSoundEnabled?"音效：开":"音效：关",0xFF516473);
        controls(p,drop,sensor,obstacles);
        controls(p,sound,haptic,reset);
        sound.setOnClickListener(v->{
            mergeSoundEnabled=!mergeSoundEnabled;
            getPreferences(0).edit().putBoolean("merge_sounds",mergeSoundEnabled).apply();
            if(mergeAudio!=null)mergeAudio.setEnabled(mergeSoundEnabled);
            sound.setText(mergeSoundEnabled?"音效：开":"音效：关");
        });
        final boolean[] fingerReleased={false};
        drop.setOnClickListener(v->{if(!fingerReleased[0])physics.drop();});
        // Press/release are handled here, without delaying rapid taps.
        // Holding triggers a fixed-rate repeat clock inside the game.
        drop.setOnTouchListener((view,event)->{
            int action=event.getActionMasked();
            if(action==MotionEvent.ACTION_DOWN){
                physics.beginAutoDrop();return true;
            }
            if(action==MotionEvent.ACTION_UP){
                physics.endAutoDrop();fingerReleased[0]=true;
                try{view.performClick();}finally{fingerReleased[0]=false;}
                return true;
            }
            if(action==MotionEvent.ACTION_CANCEL){
                physics.cancelAutoDrop();return true;
            }
            return true;
        });
        obstacles.setOnClickListener(v->{
            if(physics.trialMode()==MergeTrial.CLASSIC){showObstacleChoices();return;}
            if(physics.tryTrialSwap()){
                if(mergeAudio!=null)mergeAudio.swap();
                syncMergeControls();
            }else if(detail!=null&&!physics.trialFinished()&&!physics.trialSwapUsed()){
                detail.setText("有两颗不同的候选球时，才可交换顺序");
            }
        });
        sensor.setOnClickListener(v->{
            orientationEnabled=physics.toggleGravity();
            sensor.setText(orientationEnabled?"倾斜：开":"倾斜：关");
            if(!orientationEnabled)physics.setTilt(0);
        });
        reset.setOnClickListener(v->physics.reset());
    }
    private void syncMergeControls(){
        if(physics==null||mergeAction==null||detail==null)return;
        if(physics.trialMode()==MergeTrial.CLASSIC){
            mergeAction.setText("障碍设置");mergeAction.setEnabled(true);
            detail.setText("短按一球、长按连投 · 连续越界 5 秒失败");
        }else{
            mergeAction.setText(physics.trialSwapUsed()?"已交换":"交换一次");
            mergeAction.setEnabled(!physics.trialSwapUsed()&&!physics.trialFinished());
            detail.setText(physics.trialFinished()?physics.gameStatus():
                    "上方可看两球顺序 · 先摆位再投，不急着长按");
        }
    }
    private void showMergeTrials(){
        String[] items=new String[4];items[0]="经典自由局 · 保留障碍选项";
        for(int i=1;i<items.length;i++){
            int best=getPreferences(0).getInt("merge_trial_best_"+i,0);
            items[i]=MergeTrial.name(i)+" · "+MergeTrial.budget(i)+" 球内合成 "+MergeTrial.objective(i)
                    +(best>0?" · 最少 "+best+" 球":"");
        }
        mergeTrialDialog=true;
        physics.setPaused(true);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("更换玩法会重新开局")
                .setSingleChoiceItems(items,physics.trialMode(),(d,which)->{
                    d.dismiss();if(which!=physics.trialMode()){physics.startTrial(which);syncMergeControls();}
                }).setNegativeButton("取消",null).create();
        dialog.setOnDismissListener(d->{mergeTrialDialog=false;physics.setPaused(paused);});
        dialog.show();
    }
    private void arcadeControls(LinearLayout p){
        instructions(p,"横移离开扫描带 · 躲过提升射速 · 清屏脉冲能打断");
        boolean cue=getPreferences(0).getBoolean("arcade_cues",true);
        arcade.setCueEnabled(cue);
        Button arcadeCue=Ui.button(this,cue?"提示音开":"提示音关",0xFF315E65);
        arcadeCue.setOnClickListener(v->{
            boolean next=!getPreferences(0).getBoolean("arcade_cues",true);
            getPreferences(0).edit().putBoolean("arcade_cues",next).apply();
            arcade.setCueEnabled(next);
            arcadeCue.setText(next?"提示音开":"提示音关");
        });
        Button reset=Ui.button(this,"重新开局",0xFF286B72);
        Button haptic=hapticButton();
        Button pulse=Ui.button(this,"清屏脉冲",0xFF6861A3);
        controls(p,reset,pulse,haptic,arcadeCue);
        reset.setOnClickListener(v->arcade.reset());
        pulse.setOnClickListener(v->{
            if(arcade.usePulse())vibrateFeedback(72,210,false);
            else if(detail!=null)detail.setText("清屏脉冲次数不足");
        });
    }
    private Button explorationSound(){
        explorationAudio=new ExplorationCueAudio(this,gl);
        boolean enabled=getPreferences(0).getBoolean("exploration_cues",true);
        explorationAudio.setEnabled(enabled);
        gl.setExplorationCue(kind->{if(!paused&&explorationAudio!=null)explorationAudio.play(kind);});
        Button toggle=Ui.button(this,enabled?"提示音开":"提示音关",0xFF315E65);
        toggle.setOnClickListener(v->{
            boolean on=explorationAudio.toggle();
            getPreferences(0).edit().putBoolean("exploration_cues",on).apply();
            toggle.setText(on?"提示音开":"提示音关");
        });
        return toggle;
    }
    private void mazeControls(LinearLayout p){
        instructions(p,gl.mazeStatus());
        gl.setStatusListener(msg->{if(detail!=null)detail.setText(msg);});
        LinearLayout sticks=new LinearLayout(this);
        sticks.setGravity(Gravity.CENTER);
        p.addView(sticks,new LinearLayout.LayoutParams(-1,Ui.dp(this,114)));
        JoystickView move=new JoystickView(this,"左 · 移动");
        JoystickView look=new JoystickView(this,"右 · 视角");
        sticks.addView(move,new LinearLayout.LayoutParams(0,-1,1));
        sticks.addView(look,new LinearLayout.LayoutParams(0,-1,1));
        move.setListener((x,y)->gl.setMove(x,y));
        look.setListener((x,y)->gl.setLook(x,y));
        Button reset=Ui.button(this,"重来",0xFF315E65);
        Button music=Ui.button(this,"♪ 音乐：开",0xFF315E65);
        Button gyro=Ui.button(this,gyroSensor!=null?"方向微调：开":"无方向传感器",0xFF315E65);
        gyro.setEnabled(gyroSensor!=null);
        controls(p,reset,music,gyro,explorationSound());
        gl.setWinListener(()->reset.setText(gl.mazeRun().floor+1<MazeExpedition.FLOOR_COUNT?"下一层":"重开远征"));
        reset.setOnClickListener(v->{gl.nextMazeOrRetry();reset.setText("重来");});
        music.setOnClickListener(v->{
            if(audio==null)return;
            boolean enable=!audio.enabled();audio.setEnabled(enable);
            music.setText(enable?"♪ 音乐：开":"♪ 音乐：关");
        });
        gyro.setOnClickListener(v->{orientationEnabled=!orientationEnabled;
            gyro.setText(orientationEnabled?"方向微调：开":"方向微调：关");});
    }
    private void orbitControls(LinearLayout p){
        instructions(p,gl.surveyStatus()+" · 可自由漫游");
        gl.setStatusListener(msg->{
            if(detail!=null&&!gl.hasSelection())detail.setText(msg);
        });
        gl.setSelectionListener(msg->{
            if(detail!=null)detail.setText(msg);
        });
        Button orbit=Ui.button(this,"平移模式",0xFF315E65);
        Button favorite=Ui.button(this,"☆ 收藏",0xFF315E65);
        Button saved=Ui.button(this,"★ 列表",0xFF315E65);
        Button auto=Ui.button(this,"开始漫游",0xFF305A72);
        Button reset=Ui.button(this,"重置",0xFF305A72);
        Button locate=Ui.button(this,"目标层",0xFF305A72);
        Button scan=Ui.button(this,"测绘",0xFF326D64);
        controls(p,orbit,favorite,saved,auto);
        controls(p,locate,scan,reset,explorationSound());
        locate.setOnClickListener(v->gl.focusSurveyLayer());
        scan.setOnClickListener(v->detail.setText(gl.scanSelected()));
        orbit.setOnClickListener(v->{
            boolean rot=gl.setOrbitGesture(!gl.orbitGesture());
            orbit.setText(rot?"旋转模式":"平移模式");
        });
        favorite.setOnClickListener(v->{
            if(!gl.hasSelection()){
                detail.setText("请先单击一个星体，再点击收藏");
                return;
            }
            boolean added=gl.toggleSelectedFavorite();
            favorite.setText(added?"★ 已收藏":"☆ 收藏");
            detail.setText(gl.selectedDescription()+
                    " · 收藏总数 "+gl.favoritesCount());
        });
        gl.setSelectionListener(msg->{
            favorite.setText(gl.isSelectedFavorite()?"★ 已收藏":"☆ 收藏");
            if(detail!=null)detail.setText(msg);
        });
        saved.setOnClickListener(v->showFavorites());
        auto.setOnClickListener(v->{boolean on=gl.toggleAutoRotate();
            auto.setText(on?"暂停漫游":"恢复漫游");});
        reset.setOnClickListener(v->gl.resetUniverse());
    }
    private void showObstacleChoices(){
        if(physics==null)return;
        final boolean[] selected={physics.obstaclesOn(),physics.rackOn()};
        new AlertDialog.Builder(this)
                .setTitle("合成球障碍赛（可多选）")
                .setMultiChoiceItems(new String[]{
                        "无数字球 · 从顶部落下、遇 1024 双双清除",
                        "六角架 · 从顶部落下、六球升到 1024 后消除"
                },selected,(dialog,which,checked)->selected[which]=checked)
                .setPositiveButton("应用并重新开局",(dialog,which)->{
                    physics.setObstacles(selected[0],selected[1]);
                    detail.setText("障碍赛已更新 · 点击或长按投放 · 危险倒计时 5 秒");
                })
                .setNegativeButton("取消",null).show();
    }
    private Button hapticButton(){
        Button b=Ui.button(this,hasHapticHardware?
                (hapticsEnabled?"振动：开":"振动：关"):"无振动器",0xFF315D6E);
        b.setEnabled(hasHapticHardware);
        b.setOnClickListener(v->{
            hapticsEnabled=!hapticsEnabled;
            getPreferences(0).edit().putBoolean("haptics",hapticsEnabled).apply();
            b.setText(hapticsEnabled?"振动：开":"振动：关");
            if(hapticsEnabled)vibrateFeedback(28,110,false);
        });
        return b;
    }
    private void vibrateFeedback(int milliseconds,int amplitude,boolean throttle){
        if(!hapticsEnabled||!hasHapticHardware)return;
        long now=android.os.SystemClock.uptimeMillis();
        if(throttle&&now-lastCombatBuzz<85)return;
        if(throttle)lastCombatBuzz=now;
        try{
            if(Build.VERSION.SDK_INT>=26)
                vibrator.vibrate(VibrationEffect.createOneShot(milliseconds,
                        Math.max(1,Math.min(255,amplitude))));
            else vibrator.vibrate(milliseconds);
        }catch(RuntimeException ignored){}
    }
    private FrameLayout.LayoutParams mapLayout(){
        int px=Ui.dp(this,mapExpanded?306:128);
        FrameLayout.LayoutParams params=new FrameLayout.LayoutParams(px,px,
                Gravity.TOP|Gravity.RIGHT);
        params.setMargins(0,Ui.dp(this,79),Ui.dp(this,14),0);
        return params;
    }
    private void toggleMap(){
        if(mapOverlay==null)return;
        mapExpanded=!mapExpanded;
        mapOverlay.setExpanded(mapExpanded);
        mapOverlay.setLayoutParams(mapLayout());
        if(mapButton!=null)mapButton.setText(mapExpanded?"小图":"大图");
    }
    private void showFavorites(){
        if(gl==null)return;
        java.util.ArrayList<String> keys=gl.favoriteKeys();
        if(keys.isEmpty()){
            new AlertDialog.Builder(this).setTitle("星系收藏")
                    .setMessage("目前没有收藏。单击星体选中，再点『☆ 收藏』。")
                    .setPositiveButton("知道了",null).show();
            return;
        }
        String[] labels=new String[keys.size()];
        for(int i=0;i<keys.size();i++)
            labels[i]="★ 星体 "+keys.get(i)+" · 点击定位";
        new AlertDialog.Builder(this).setTitle("我的星系收藏（"+
                keys.size()+"）").setItems(labels,
                (dialog,which)->gl.focusFavorite(keys.get(which)))
                .setNegativeButton("关闭",null).show();
    }

    private void togglePause(){
        paused=!paused;pauseButton.setText(paused?"继续":"暂停");
        if(gl!=null)gl.setPaused(paused);
        if(arcade!=null)arcade.setPaused(paused);
        if(physics!=null)physics.setPaused(paused);
        if(audio!=null){if(paused)audio.stop();else audio.start();}
    }
    @Override public void onSensorChanged(SensorEvent event){
        if(paused)return;
        if(mode.equals("physics")&&physics!=null&&orientationEnabled &&
                event.sensor==tiltSensor){
            float tiltValue;
            if(event.sensor.getType()==Sensor.TYPE_ROTATION_VECTOR){
                float[] matrix=new float[9];
                SensorManager.getRotationMatrixFromVector(matrix,event.values);
                // Device-to-world third row yields horizontal gravity component.
                tiltValue=-matrix[6]/.65f;
            }else{
                tiltValue=-event.values[0]/6.3f;
            }
            smoothedTilt=smoothedTilt*.85f+Math.max(-1,Math.min(1,tiltValue))*.15f;
            physics.setTilt(smoothedTilt);
        }
        if(mode.equals("maze")&&gl!=null&&orientationEnabled&&
                event.sensor==gyroSensor){
            if(lastGyroNs!=0){
                float dt=Math.max(0,Math.min(.055f,(event.timestamp-lastGyroNs)/1e9f));
                float turn=event.values[1];
                if(Math.abs(turn)>.017f)gl.applyGyroYaw(-turn*dt*.25f);
            }
            lastGyroNs=event.timestamp;
        }
    }
    @Override public void onAccuracyChanged(Sensor sensor,int accuracy){}
    @Override protected void onResume(){
        super.onResume();
        if(gl!=null)gl.onResume();
        if(physics!=null)physics.setPaused(paused||mergeTrialDialog);
        if(arcade!=null)arcade.setPaused(paused);
        if(sensors!=null){
            if(mode.equals("physics")&&tiltSensor!=null)
                sensors.registerListener(this,tiltSensor,SensorManager.SENSOR_DELAY_GAME);
            if(mode.equals("maze")&&gyroSensor!=null)
                sensors.registerListener(this,gyroSensor,SensorManager.SENSOR_DELAY_GAME);
        }
        lastGyroNs=0;
        if(audio!=null&&!paused)audio.start();
    }
    @Override protected void onPause(){
        if(sensors!=null)sensors.unregisterListener(this);
        if(audio!=null)audio.stop();
        if(gl!=null)gl.onPause();
        if(physics!=null)physics.setPaused(true);
        if(arcade!=null)arcade.setPaused(true);
        super.onPause();
    }
    @Override protected void onDestroy(){
        if(audio!=null)audio.release();
        if(mergeAudio!=null)mergeAudio.release();
        if(arcade!=null)arcade.releaseCues();
        super.onDestroy();
    }
}
