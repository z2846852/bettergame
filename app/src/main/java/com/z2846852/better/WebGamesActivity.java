package com.z2846852.better;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;

public final class WebGamesActivity extends Activity {
    private WebView web;
    private static final String HOST="appassets.androidplatform.net";
    private static final String HOME="https://"+HOST+"/assets/webgames/index.html?lang=zh";
    private static boolean local(Uri u){
        return "https".equals(u.getScheme()) && HOST.equals(u.getHost())
            && u.getPort()==-1 && u.getPath()!=null && (u.getPath().startsWith("/assets/webgames/") || u.getPath().startsWith("/assets/puzzles/"));
    }
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        String launch=getIntent().getStringExtra("mode");
        getWindow().setStatusBarColor(Ui.BG);getWindow().setNavigationBarColor(Ui.BG);
        LinearLayout shell=new LinearLayout(this);shell.setOrientation(LinearLayout.VERTICAL);shell.setBackgroundColor(Ui.BG);
        LinearLayout bar=new LinearLayout(this);bar.setGravity(Gravity.CENTER_VERTICAL);bar.setPadding(Ui.dp(this,8),Ui.dp(this,4),Ui.dp(this,8),Ui.dp(this,4));Ui.chrome(bar);
        Button back=Ui.button(this,"‹ 返回",Ui.PANEL);bar.addView(back,new LinearLayout.LayoutParams(Ui.dp(this,68),Ui.dp(this,48)));back.setOnClickListener(v->onBackPressed());
        LinearLayout titles=new LinearLayout(this);titles.setOrientation(LinearLayout.VERTICAL);titles.setGravity(Gravity.CENTER);
        TextView title=Ui.text(this,"puzzle_pulse".equals(launch)?"数码宝贝篇":"puzzle_ants".equals(launch)?"蚂蚁搬家":"离线游戏库",16,Ui.INK);title.setTypeface(android.graphics.Typeface.DEFAULT,android.graphics.Typeface.BOLD);title.setGravity(Gravity.CENTER);titles.addView(title);
        TextView version=Ui.text(this,VersionHistory.label(this),10,Ui.MUTED);version.setGravity(Gravity.CENTER);titles.addView(version);
        bar.addView(titles,new LinearLayout.LayoutParams(0,-2,1));
        Button home=Ui.button(this,"游戏列表",Ui.PANEL);bar.addView(home,new LinearLayout.LayoutParams(Ui.dp(this,84),Ui.dp(this,48)));home.setOnClickListener(v->web.loadUrl(HOME));
        shell.addView(bar);web=new WebView(this);web.setBackgroundColor(Ui.BG);shell.addView(web,new LinearLayout.LayoutParams(-1,0,1));setContentView(shell);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        WebViewAssetLoader loader=new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){
                return !local(req.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
                Uri u=req.getUrl();
                if(local(u)){
                    if(u.getPath().endsWith("/"))u=u.buildUpon().appendPath("index.html").build();
                    WebResourceResponse result=loader.shouldInterceptRequest(u);
                    if(result!=null)return result;
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",java.util.Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
        });
        String page="puzzle_parking".equals(launch)?"https://"+HOST+"/assets/puzzles/parking/index.html":
            "puzzle_pulse".equals(launch)?"https://"+HOST+"/assets/puzzles/pulse/index.html":
            "puzzle_ants".equals(launch)?"https://"+HOST+"/assets/puzzles/ants/index.html":
            "puzzle_shove".equals(launch)?"https://"+HOST+"/assets/puzzles/shove/index.html":HOME;
        if(saved==null || web.restoreState(saved)==null)web.loadUrl(page);
    }
    @Override protected void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);web.saveState(out);}
    @Override protected void onPause(){web.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();web.onResume();}
    @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else finish();}
    @Override protected void onDestroy(){web.stopLoading();web.destroy();super.onDestroy();}
}
