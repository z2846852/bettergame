package com.z2846852.better;

import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.StateListAnimator;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.View;
import android.widget.Button;

/** Game-specific controls. Keep Android Buttons for accessibility and key navigation. */
final class VirusChrome {
    static void press(Button b){
        StateListAnimator press=new StateListAnimator();
        press.addState(new int[]{android.R.attr.state_pressed},scale(b,.94f,65));
        press.addState(new int[]{},scale(b,1,126));b.setStateListAnimator(press);
    }
    private static ObjectAnimator scale(Button b,float value,long duration){
        ObjectAnimator a=ObjectAnimator.ofPropertyValuesHolder(b,
            PropertyValuesHolder.ofFloat(View.SCALE_X,value),
            PropertyValuesHolder.ofFloat(View.SCALE_Y,value));
        a.setDuration(duration);return a;
    }
    static void launch(Button b){
        Context c=b.getContext();
        GradientDrawable d=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{0xffdafff5,0xff7affd7,0xff49c5ff});
        d.setCornerRadius(Ui.dp(c,15));d.setStroke(Ui.dp(c,1),0xffb9ffed);
        b.setTextColor(0xff08263a);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0xbbffffff),d,Ui.bg(Color.WHITE,15,c)));
    }
    static void node(Button b,boolean current,boolean boss){
        int ink=boss?0xffffce80:0xff73f9e5;
        if(current)b.setTextColor(0xff08142c);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x77ffffff),new Portal(current,b.isEnabled(),ink),
            Ui.bg(Color.WHITE,24,b.getContext())));
    }
    private static final class Portal extends Drawable {
        final int ink;
        final boolean current,unlocked;
        final Paint brush=new Paint(Paint.ANTI_ALIAS_FLAG);
        final Shader face;
        Portal(boolean current,boolean unlocked,int ink){
            this.current=current;this.unlocked=unlocked;this.ink=ink;
            face=new RadialGradient(-6,-15,35,current?0xffffffff:unlocked?0xff375475:0xff1e3050,
                    current?ink:0xff09142c,Shader.TileMode.CLAMP);
        }
        @Override public void draw(Canvas c){
            Rect b=getBounds();float scale=Math.min(b.width(),b.height())/48f;
            c.save();c.translate(b.exactCenterX(),b.exactCenterY());c.scale(scale,scale);
            brush.setColor(unlocked?ink:0x66296991);brush.setStrokeWidth(1.3f);brush.setStyle(Paint.Style.STROKE);
            c.drawLine(-b.width()/scale/2,0,-21,0,brush);c.drawLine(21,0,b.width()/scale/2,0,brush);
            brush.setColor(Color.WHITE);brush.setStyle(Paint.Style.FILL);brush.setShader(face);c.drawCircle(0,0,19.5f,brush);
            brush.setShader(null);brush.setColor(unlocked?ink:0xff3d5679);brush.setStyle(Paint.Style.STROKE);
            c.drawCircle(0,0,20,brush);
            if(current){
                brush.setStrokeWidth(2.1f);
                c.drawArc(-23,-23,23,23,120,120,false,brush);
                c.drawArc(-23,-23,23,23,-60,120,false,brush);
            }
            c.restore();
        }
        @Override public int getOpacity(){return PixelFormat.TRANSLUCENT;}
        @Override public void setAlpha(int a){brush.setAlpha(a);}
        @Override public void setColorFilter(ColorFilter f){brush.setColorFilter(f);}
    }
}
