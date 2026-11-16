package com.z2846852.better;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Contains a live demo surface plus native Android controls, no screenshot stand-ins. */
public final class DemoActivity extends Activity {
    private Game3DView gl;
    private Physics2DView physics;
    private Arcade2DView arcade;
    private String mode;
    private boolean paused=false;
    private Button pauseButton;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().setStatusBarColor(0xFF0A1A2B);
        getWindow().setNavigationBarColor(0xFF0A1A2B);
        mode=getIntent().getStringExtra("mode");
        if(mode==null)mode="physics";
        FrameLayout root=new FrameLayout(this);root.setBackgroundColor(0xFF0A1A2B);
        setContentView(root);
        switch(mode){
            case "maze":case "orbit":
                gl=new Game3DView(this,mode.equals("maze"));
                root.addView(gl,new FrameLayout.LayoutParams(-1,-1));break;
            case "arcade":
                arcade=new Arcade2DView(this);
                root.addView(arcade,new FrameLayout.LayoutParams(-1,-1));break;
            default:
                physics=new Physics2DView(this);
                root.addView(physics,new FrameLayout.LayoutParams(-1,-1));break;
        }
        LinearLayout top=new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(Ui.dp(this,10),Ui.dp(this,6),Ui.dp(this,10),Ui.dp(this,6));
        top.setBackground(Ui.bg(0xDD0D1E2E,13,this));
        FrameLayout.LayoutParams header=new FrameLayout.LayoutParams(-1,Ui.dp(this,62),Gravity.TOP);
        header.setMargins(Ui.dp(this,9),Ui.dp(this,9),Ui.dp(this,9),0);
        root.addView(top,header);
        Button back=Ui.button(this,"‹",0xFF28465F);
        top.addView(back,new LinearLayout.LayoutParams(Ui.dp(this,43),Ui.dp(this,43)));
        back.setOnClickListener(v->finish());
        String title=mode.equals("maze")?"3D · 迷宫探索":mode.equals("orbit")?"3D · 立方体星系":
                mode.equals("arcade")?"2D · 星际闪避":"2D · 弹球物理";
        TextView heading=Ui.text(this,title,17,Color.WHITE);heading.setTypeface(null,1);
        heading.setGravity(Gravity.CENTER);
        top.addView(heading,new LinearLayout.LayoutParams(0,-1,1));
        pauseButton=Ui.button(this,"暂停",0xFF25495C);
        top.addView(pauseButton,new LinearLayout.LayoutParams(Ui.dp(this,65),Ui.dp(this,43)));
        pauseButton.setOnClickListener(v->togglePause());

        LinearLayout controls=new LinearLayout(this);
        controls.setGravity(Gravity.CENTER);
        controls.setOrientation(LinearLayout.VERTICAL);
        controls.setPadding(Ui.dp(this,10),Ui.dp(this,9),Ui.dp(this,10),Ui.dp(this,9));
        controls.setBackground(Ui.bg(0xDE0D1E2E,14,this));
        FrameLayout.LayoutParams ctl=new FrameLayout.LayoutParams(-1,Ui.dp(this,130),Gravity.BOTTOM);
        ctl.setMargins(Ui.dp(this,10),0,Ui.dp(this,10),Ui.dp(this,12));
        root.addView(controls,ctl);
        if(mode.equals("maze"))mazeControls(controls);
        else if(mode.equals("orbit"))orbitControls(controls);
        else if(mode.equals("arcade"))arcadeControls(controls);
        else physicsControls(controls);
    }
    private TextView addInfo(LinearLayout parent,String text){
        TextView info=Ui.text(this,text,12,0xFFBED4E0);
        info.setGravity(Gravity.CENTER);
        parent.addView(info,new LinearLayout.LayoutParams(-1,Ui.dp(this,35)));
        return info;
    }
    private void buttons(LinearLayout parent,Button... array){
        LinearLayout bar=new LinearLayout(this);bar.setGravity(Gravity.CENTER);
        parent.addView(bar,new LinearLayout.LayoutParams(-1,Ui.dp(this,67)));
        for(Button b:array){
            LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,Ui.dp(this,54),1);
            p.setMargins(Ui.dp(this,3),0,Ui.dp(this,3),0);
            bar.addView(b,p);
        }
    }
    private void mazeControls(LinearLayout p){
        TextView instruction=addInfo(p,"长按移动或转向，左右拖动环顾；走向绿色光柱");
        gl.setWinListener(()->instruction.setText("✓ 抵达绿色终点！点击『重置』重新探索"));
        Button left=Ui.button(this,"↶ 左转",0xFF285276);
        Button forward=Ui.button(this,"↑ 前进",0xFF24745C);
        Button backward=Ui.button(this,"↓ 后退",0xFF3C5064);
        Button right=Ui.button(this,"右转 ↷",0xFF285276);
        Button reset=Ui.button(this,"重置",0xFF3B5F63);
        buttons(p,left,forward,backward,right,reset);
        reset.setOnClickListener(v->{gl.resetMaze();instruction.setText("长按移动或转向，左右拖动环顾；走向绿色光柱");});
        hold(left,0);hold(forward,1);hold(backward,2);hold(right,3);
    }
    private void hold(Button b,int action){
        b.setOnTouchListener((v,e)->{
            int a=e.getActionMasked();
            if(a==MotionEvent.ACTION_DOWN){gl.setControl(action,true);return true;}
            if(a==MotionEvent.ACTION_UP||a==MotionEvent.ACTION_CANCEL){gl.setControl(action,false);return true;}
            return true;
        });
    }
    private void orbitControls(LinearLayout p){
        addInfo(p,"拖动旋转视角，双指捏合缩放；立方体采用真实 3D 深度和光照");
        Button plus=Ui.button(this,"＋ 添加",0xFF286B66);
        Button minus=Ui.button(this,"－ 减少",0xFF35526B);
        Button auto=Ui.button(this,"暂停自转",0xFF35526B);
        buttons(p,minus,plus,auto);
        minus.setOnClickListener(v->gl.addCube(-1));
        plus.setOnClickListener(v->gl.addCube(1));
        auto.setOnClickListener(v->{boolean active=gl.toggleAutoRotate();auto.setText(active?"暂停自转":"恢复自转");});
    }
    private void arcadeControls(LinearLayout p){
        addInfo(p,"手指在场景中左右移动飞船；自动射击，撞到陨石会失去生命");
        Button restart=Ui.button(this,"重新开局",0xFF276C74);
        buttons(p,restart);restart.setOnClickListener(v->arcade.reset());
    }
    private void physicsControls(LinearLayout p){
        addInfo(p,"拖动手指并松开发射新球；球会受到重力、边界和彼此碰撞");
        Button add=Ui.button(this,"＋ 随机球",0xFF246B72);
        Button gravity=Ui.button(this,"关闭重力",0xFF345273);
        Button reset=Ui.button(this,"重置",0xFF345273);
        buttons(p,add,gravity,reset);
        add.setOnClickListener(v->physics.addRandom());
        gravity.setOnClickListener(v->{boolean on=physics.toggleGravity();gravity.setText(on?"关闭重力":"开启重力");});
        reset.setOnClickListener(v->physics.reset());
    }
    private void togglePause(){
        paused=!paused;pauseButton.setText(paused?"继续":"暂停");
        if(gl!=null)gl.setPaused(paused);
        if(arcade!=null)arcade.setPaused(paused);
        if(physics!=null)physics.setPaused(paused);
    }
    @Override protected void onResume(){super.onResume();if(gl!=null)gl.onResume();}
    @Override protected void onPause(){if(gl!=null)gl.onPause();super.onPause();}
}
