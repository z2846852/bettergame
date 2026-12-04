package com.z2846852.better;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.graphics.drawable.StateListDrawable;
import android.view.Gravity;
import android.widget.Button;
import android.widget.TextView;

/** Shared game chrome; gameplay renderers retain their own artwork and coordinates. */
final class Ui {
    static final int BG=0xFF0B101D, PANEL=0xFF161F34, LINE=0xFF344461, INK=0xFFF2F5FF,
        MUTED=0xFFAFBED8, ACCENT=0xFF88E8DB, GOLD=0xFFFFD487;
    private Ui(){}
    static int dp(Context c,float n){return Math.round(n*c.getResources().getDisplayMetrics().density);}
    static GradientDrawable bg(int color,float radius,Context c){
        GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(c,radius));return d;
    }
    static GradientDrawable stroke(int color,int outline,float radius,Context c){
        GradientDrawable d=bg(color,radius,c);d.setStroke(dp(c,1),outline);return d;
    }
    static GradientDrawable gradient(Context c,int from,int to,int outline,float radius){
        GradientDrawable d=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{from,to});
        d.setCornerRadius(dp(c,radius));d.setStroke(dp(c,1),outline);return d;
    }
    static void chrome(android.view.View v){v.setBackground(gradient(v.getContext(),0xF5212B46,0xF510182B,LINE,14));}
    static RippleDrawable ripple(Context c,int fill,int outline,float radius){
        return new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF),stroke(fill,outline,radius,c),bg(Color.WHITE,radius,c));
    }
    static TextView text(Context c,String text,int size,int color){
        TextView t=new TextView(c);t.setText(text);t.setTextColor(color);t.setTextSize(size);return t;
    }
    static Button button(Context c,String name,int color){
        Button b=new Button(c);b.setAllCaps(false);b.setText(name);b.setTextSize(13);
        b.setTypeface(Typeface.DEFAULT,Typeface.BOLD);b.setGravity(Gravity.CENTER);b.setIncludeFontPadding(false);
        b.setTextColor(new ColorStateList(new int[][]{new int[]{-android.R.attr.state_enabled},new int[]{}},new int[]{0xFF8290A2,INK}));
        b.setMinWidth(0);b.setMinimumWidth(0);b.setMinHeight(0);b.setMinimumHeight(0);
        b.setPadding(dp(c,6),dp(c,3),dp(c,6),dp(c,3));b.setStateListAnimator(null);
        StateListDrawable states=new StateListDrawable();
        states.addState(new int[]{-android.R.attr.state_enabled},stroke(0xFF192136,0xFF293650,10,c));
        states.addState(new int[]{},ripple(c,color,LINE,10));b.setBackground(states);
        return b;
    }
    static void primary(Button b){Context c=b.getContext();b.setTextColor(BG);b.setBackground(ripple(c,ACCENT,ACCENT,12));b.setTextSize(16);}
}
