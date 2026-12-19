package com.z2846852.better;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.view.View;

/** Live map: same deterministic grid as the GL maze, never an invented map. */
public final class MazeMapView extends View {
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Game3DView scene;
    private boolean expanded=false;
    private final Path arrow=new Path();
    public MazeMapView(Context context,Game3DView scene){
        super(context);this.scene=scene;
        setClickable(true);
        setContentDescription("后室地图：点击放大或缩小，圆点表示自己的当前位置");
        setOnClickListener(v->toggle());
    }
    public boolean expanded(){return expanded;}
    public void setExpanded(boolean value){expanded=value;invalidate();}
    public void toggle(){expanded=!expanded;invalidate();}
    private float dp(float x){return x*getResources().getDisplayMetrics().density;}
    @Override protected void onDraw(Canvas canvas){
        super.onDraw(canvas);
        float w=getWidth(),h=getHeight();
        float pad=dp(9);
        float side=Math.min(w-2*pad,h-2*pad);
        float ox=(w-side)/2,oy=(h-side)/2;
        p.setStyle(Paint.Style.FILL);
        p.setColor(0xE8101C2B);
        canvas.drawRoundRect(0,0,w,h,dp(12),dp(12),p);
        float cell=side/MazeModel.SIZE;
        MazeExpedition run=scene.mazeRun();if(run==null)return;
        for(int y=0;y<MazeModel.SIZE;y++)for(int x=0;x<MazeModel.SIZE;x++){
            p.setColor(MazeModel.wall(run.walls,x,y)?0xFFA38D59:0xFF293B48);
            float xx=ox+x*cell,yy=oy+y*cell;
            canvas.drawRect(xx,yy,xx+cell+.35f,yy+cell+.35f,p);
        }
        int[] goal=MazeModel.exit();
        p.setColor(run.open()?0xFF65FFC4:0xFFEBA651);
        canvas.drawCircle(ox+(goal[0]+.5f)*cell,oy+(goal[1]+.5f)*cell,
                cell*.46f,p);
        for(int i=0;i<3;i++){
            float cx=ox+(run.cols[i]+.5f)*cell,cy=oy+(run.rows[i]+.5f)*cell,r=Math.max(dp(2.5f),cell*.39f);
            p.setColor(run.has(i)?0xFF6FEEBF:0xFFFFC367);
            canvas.drawRect(cx-r,cy-r,cx+r,cy+r,p);
            if(expanded){p.setColor(0xFF122435);p.setTextSize(Math.min(dp(12),cell*.8f));
                p.setTextAlign(Paint.Align.CENTER);canvas.drawText(Integer.toString(i+1),cx,cy+r*.63f,p);}
        }
        float x=ox+scene.playerX()*cell,y=oy+scene.playerZ()*cell;
        float radius=Math.max(dp(3.8f),cell*.46f);
        float yaw=scene.playerYaw();
        p.setColor(0xFF173B53);
        canvas.drawCircle(x,y,radius+dp(2),p);
        p.setColor(0xFFFFDA81);
        canvas.drawCircle(x,y,radius,p);
        // Camera world heading is (sin(yaw), -cos(yaw)): map X right, Z down.
        arrow.rewind();
        arrow.moveTo(x+(float)Math.sin(yaw)*radius*2.4f,
                y-(float)Math.cos(yaw)*radius*2.4f);
        arrow.lineTo(x+(float)Math.sin(yaw+2.5)*radius,
                y-(float)Math.cos(yaw+2.5)*radius);
        arrow.lineTo(x+(float)Math.sin(yaw-2.5)*radius,
                y-(float)Math.cos(yaw-2.5)*radius);
        arrow.close();canvas.drawPath(arrow,p);
        p.setColor(0xFFEAF5FC);p.setTextSize(dp(expanded?12:9));
        p.setTextAlign(Paint.Align.CENTER);
        canvas.drawText("方块→继电器 · "+run.powered()+"/2",
                w/2,h-dp(2),p);
        if(getVisibility()==VISIBLE)postInvalidateDelayed(100);
    }
}
