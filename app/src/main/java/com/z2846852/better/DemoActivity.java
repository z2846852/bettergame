package com.z2846852.better;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Bundle;
import android.view.Gravity;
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
    private SensorManager sensors;
    private Sensor tiltSensor,gyroSensor;
    private String mode;
    private boolean paused=false,sensorActive=false;
    private long lastGyroNs=0;
    private Button pauseButton;
    private TextView detail;
    private boolean orientationEnabled=true;
    private float smoothedTilt=0;
    private int statusCounter=0;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().setStatusBarColor(0xFF0A1A2B);
        getWindow().setNavigationBarColor(0xFF0A1A2B);
        mode=getIntent().getStringExtra("mode");if(mode==null)mode="physics";
        sensors=(SensorManager)getSystemService(Context.SENSOR_SERVICE);
        if(sensors!=null){
            tiltSensor=sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            if(tiltSensor==null)tiltSensor=sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            gyroSensor=sensors.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        }
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(0xFF0A1A2B);setContentView(root);
        if(mode.equals("maze")||mode.equals("orbit")){
            gl=new Game3DView(this,mode.equals("maze"));
            root.addView(gl,new FrameLayout.LayoutParams(-1,-1));
        }else if(mode.equals("arcade")){
            arcade=new Arcade2DView(this);
            root.addView(arcade,new FrameLayout.LayoutParams(-1,-1));
        }else{
            physics=new Physics2DView(this);
            root.addView(physics,new FrameLayout.LayoutParams(-1,-1));
        }
        LinearLayout top=new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(Ui.dp(this,8),Ui.dp(this,5),Ui.dp(this,8),Ui.dp(this,5));
        top.setBackground(Ui.bg(0xE20D1E2E,13,this));
        FrameLayout.LayoutParams header=new FrameLayout.LayoutParams(-1,Ui.dp(this,60),Gravity.TOP);
        header.setMargins(Ui.dp(this,9),Ui.dp(this,9),Ui.dp(this,9),0);
        root.addView(top,header);
        Button back=Ui.button(this,"‹",0xFF28465F);
        top.addView(back,new LinearLayout.LayoutParams(Ui.dp(this,43),Ui.dp(this,43)));
        back.setOnClickListener(v->finish());
        String title=mode.equals("maze")?"3D · 后室逃脱":mode.equals("orbit")?"3D · 无垠宇宙":
                mode.equals("arcade")?"2D · 星战弹幕":"2D · 1024 合成球";
        TextView heading=Ui.text(this,title,16,Color.WHITE);
        heading.setTypeface(null,1);heading.setGravity(Gravity.CENTER);
        top.addView(heading,new LinearLayout.LayoutParams(0,-1,1));
        pauseButton=Ui.button(this,"暂停",0xFF25495C);
        top.addView(pauseButton,new LinearLayout.LayoutParams(Ui.dp(this,65),Ui.dp(this,43)));
        pauseButton.setOnClickListener(v->togglePause());

        LinearLayout bottom=new LinearLayout(this);
        bottom.setGravity(Gravity.CENTER);
        bottom.setOrientation(LinearLayout.VERTICAL);
        bottom.setPadding(Ui.dp(this,8),Ui.dp(this,7),Ui.dp(this,8),Ui.dp(this,7));
        bottom.setBackground(Ui.bg(0xDB0D1E2E,14,this));
        // Two 114dp joysticks plus 33dp hint + 55dp buttons + padding need 216dp.\n        int height=mode.equals("maze")?228:128;
        FrameLayout.LayoutParams ctl=new FrameLayout.LayoutParams(-1,Ui.dp(this,height),Gravity.BOTTOM);
        ctl.setMargins(Ui.dp(this,10),0,Ui.dp(this,10),Ui.dp(this,12));
        root.addView(bottom,ctl);
        if(mode.equals("maze"))mazeControls(bottom);
        else if(mode.equals("orbit"))orbitControls(bottom);
        else if(mode.equals("arcade"))arcadeControls(bottom);
        else physicsControls(bottom);
        if(mode.equals("maze")){
            audio=new BackroomsAudio();
        }
    }
    private void instructions(LinearLayout parent,String message){
        detail=Ui.text(this,message,12,0xFFBFDBE3);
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
        instructions(p,"拖动选择投放点 · 合并 2→4→…→1024 · 堆过危险线即结束");
        Button drop=Ui.button(this,"投放",0xFF257A79);
        Button sensor=Ui.button(this,tiltSensor!=null?"陀螺仪 ON":"无姿态传感器",0xFF365774);
        Button reset=Ui.button(this,"重置",0xFF365774);
        sensor.setEnabled(tiltSensor!=null);
        controls(p,drop,sensor,reset);
        drop.setOnClickListener(v->physics.drop());
        sensor.setOnClickListener(v->{
            orientationEnabled=physics.toggleGravity();
            sensor.setText(orientationEnabled?"陀螺仪 ON":"陀螺仪 OFF");
            if(!orientationEnabled)physics.setTilt(0);
        });
        reset.setOnClickListener(v->physics.reset());
    }
    private void arcadeControls(LinearLayout p){
        instructions(p,"滑动控制飞船 · 自动三连射 · 血条/攻击数字 · Boss 每 5 波出现");
        Button reset=Ui.button(this,"重新开局",0xFF286B72);
        controls(p,reset);
        reset.setOnClickListener(v->arcade.reset());
    }
    private void mazeControls(LinearLayout p){
        instructions(p,"左摇杆调整视角，右摇杆移动 · 陀螺仪微调 · 寻找出口");
        gl.setWinListener(()->detail.setText("✓ 找到出口！点下方『重来』探索新路线"));
        LinearLayout sticks=new LinearLayout(this);
        sticks.setGravity(Gravity.CENTER);
        p.addView(sticks,new LinearLayout.LayoutParams(-1,Ui.dp(this,114)));
        JoystickView look=new JoystickView(this,"左 · 视角");
        JoystickView move=new JoystickView(this,"右 · 移动");
        sticks.addView(look,new LinearLayout.LayoutParams(0,-1,1));
        sticks.addView(move,new LinearLayout.LayoutParams(0,-1,1));
        look.setListener((x,y)->gl.setLook(x,y));
        move.setListener((x,y)->gl.setMove(x,y));
        Button reset=Ui.button(this,"重来",0xFF315E65);
        Button music=Ui.button(this,"♪ 音乐 ON",0xFF315E65);
        Button gyro=Ui.button(this,gyroSensor!=null?"陀螺微调 ON":"无陀螺仪",0xFF315E65);
        gyro.setEnabled(gyroSensor!=null);
        controls(p,reset,music,gyro);
        reset.setOnClickListener(v->{gl.resetMaze();detail.setText("左摇杆调整视角，右摇杆移动 · 寻找出口");});
        music.setOnClickListener(v->{
            if(audio==null)return;
            boolean enable=!audio.enabled();audio.setEnabled(enable);
            music.setText(enable?"♪ 音乐 ON":"♪ 音乐 OFF");
        });
        gyro.setOnClickListener(v->{orientationEnabled=!orientationEnabled;
            gyro.setText(orientationEnabled?"陀螺微调 ON":"陀螺微调 OFF");});
    }
    private void orbitControls(LinearLayout p){
        instructions(p,"双指连续缩放进入下层宇宙 · 单指改变视角 · 缩放无固定终点");
        gl.setStatusListener(msg->{if(detail!=null)detail.setText(msg);});
        Button up=Ui.button(this,"＋ 深入",0xFF2B7675);
        Button down=Ui.button(this,"－ 远离",0xFF305A72);
        Button density=Ui.button(this,"＋ 星体",0xFF305A72);
        Button auto=Ui.button(this,"暂停漫游",0xFF305A72);
        Button reset=Ui.button(this,"重置",0xFF305A72);
        controls(p,down,up,density,auto,reset);
        up.setOnClickListener(v->gl.zoomBy(1.0));
        down.setOnClickListener(v->gl.zoomBy(-1.0));
        density.setOnClickListener(v->gl.addCube(1));
        auto.setOnClickListener(v->{boolean on=gl.toggleAutoRotate();
            auto.setText(on?"暂停漫游":"恢复漫游");});
        reset.setOnClickListener(v->gl.resetUniverse());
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
        super.onPause();
    }
    @Override protected void onDestroy(){
        if(audio!=null)audio.release();
        super.onDestroy();
    }
}
