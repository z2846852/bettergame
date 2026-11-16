package com.z2846852.better;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.MotionEvent;
import android.view.View;

/** Floating dual-analog touch stick. X,Y in [-1,1], no physical controller needed. */
public final class JoystickView extends View {
    public interface Listener{void onStick(float x,float y);}
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private Listener listener;
    private float x=0,y=0;
    private final String label;
    private int pointer=-1;
    public JoystickView(Context context,String label){
        super(context);this.label=label;
        setContentDescription("虚拟摇杆："+label);
        setClickable(true);
    }
    public void setListener(Listener l){listener=l;}
    private float dp(float v){return getResources().getDisplayMetrics().density*v;}
    @Override protected void onDraw(Canvas canvas){
        super.onDraw(canvas);
        float cx=getWidth()*.5f,cy=getHeight()*.47f;
        float r=Math.min(getWidth()*.33f,getHeight()*.31f);
        p.setStyle(Paint.Style.FILL);p.setColor(0x99112736);
        canvas.drawCircle(cx,cy,r+dp(6),p);
        p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(dp(2));
        p.setColor(0xCC6BB9C0);canvas.drawCircle(cx,cy,r,p);
        canvas.drawLine(cx-r*.65f,cy,cx+r*.65f,cy,p);
        canvas.drawLine(cx,cy-r*.65f,cx,cy+r*.65f,p);
        p.setStyle(Paint.Style.FILL);p.setColor(0xFF74E2CE);
        canvas.drawCircle(cx+x*r*.78f,cy+y*r*.78f,dp(15),p);
        p.setColor(0xFFFFFEF3);p.setTextAlign(Paint.Align.CENTER);
        p.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);p.setTextSize(dp(11));
        canvas.drawText(label,cx,getHeight()-dp(5),p);
    }
    private void change(float newX,float newY){
        x=newX;y=newY;if(listener!=null)listener.onStick(x,y);invalidate();
    }
    @Override public boolean onTouchEvent(MotionEvent event){
        int action=event.getActionMasked(),index=event.getActionIndex();
        if(action==MotionEvent.ACTION_DOWN||action==MotionEvent.ACTION_POINTER_DOWN){
            if(pointer<0)pointer=event.getPointerId(index);
        }
        if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL||
                action==MotionEvent.ACTION_POINTER_UP){
            if(action==MotionEvent.ACTION_CANCEL||event.getPointerId(index)==pointer){
                pointer=-1;change(0,0);return true;
            }
        }
        if(pointer>=0){
            int i=event.findPointerIndex(pointer);
            if(i>=0){
                float cx=getWidth()*.5f,cy=getHeight()*.47f;
                float r=Math.max(1,Math.min(getWidth()*.33f,getHeight()*.31f));
                float sx=(event.getX(i)-cx)/r,sy=(event.getY(i)-cy)/r;
                float length=(float)Math.hypot(sx,sy);
                if(length>1){sx/=length;sy/=length;}
                if(length<.10f){sx=0;sy=0;}
                change(sx,sy);
            }
        }
        return true;
    }
}
