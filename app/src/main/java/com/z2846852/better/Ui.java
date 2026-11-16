package com.z2846852.better;

import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.widget.Button;
import android.widget.TextView;

final class Ui {
    private Ui(){}
    static int dp(Context c,float n){return Math.round(n*c.getResources().getDisplayMetrics().density);}
    static GradientDrawable bg(int color,float radius,Context c){
        GradientDrawable d=new GradientDrawable(); d.setColor(color);d.setCornerRadius(dp(c,radius));return d;
    }
    static GradientDrawable stroke(int color,int outline,float radius,Context c){
        GradientDrawable d=bg(color,radius,c);d.setStroke(dp(c,1),outline);return d;
    }
    static TextView text(Context c,String text,int size,int color){
        TextView t=new TextView(c); t.setText(text);t.setTextColor(color);t.setTextSize(size);return t;
    }
    static Button button(Context c,String name,int color){
        Button b=new Button(c);b.setAllCaps(false);b.setText(name);b.setTextSize(13);
        b.setTextColor(Color.WHITE);b.setGravity(Gravity.CENTER);
        b.setPadding(dp(c,4),0,dp(c,4),0);b.setBackground(stroke(color,0x775D8B9B,12,c));
        return b;
    }
}
