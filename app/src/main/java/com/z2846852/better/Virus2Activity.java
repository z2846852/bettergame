package com.z2846852.better;

import android.app.Activity;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.WindowManager;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;
import java.util.Collections;

/** Dedicated offline host. Virus 2 does not import any Virus 1 gameplay or save state. */
public final class Virus2Activity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ENTRY = "https://" + HOST + "/assets/virus2/index.html";
    private WebView web;
    private Vibrator vibrator;
    private boolean stopped;

    static boolean isLocal(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && HOST.equals(uri.getHost())
            && uri.getPort() == -1 && uri.getUserInfo() == null && uri.getPath() != null
            && uri.getPath().startsWith("/assets/virus2/")
            && !uri.getPath().contains("..") && !uri.getPath().contains("\\");
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(0xFFF1E0B6);
        getWindow().setNavigationBarColor(Build.VERSION.SDK_INT >= 26 ? 0xFFF1E0B6 : 0xFF594331);
        int chrome = getWindow().getDecorView().getSystemUiVisibility() | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= 26) chrome |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        getWindow().getDecorView().setSystemUiVisibility(chrome);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        web = new WebView(this);
        web.setBackgroundColor(0xFFF1E0B6);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.setImportantForAccessibility(WebView.IMPORTANT_FOR_ACCESSIBILITY_YES);
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        web.addJavascriptInterface(new Haptics(), "Virus2Haptics");
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (request.isForMainFrame() && "virus2".equals(uri.getScheme()) && "home".equals(uri.getHost())) {
                    finish();
                    return true;
                }
                return !isLocal(uri);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (isLocal(request.getUrl())) {
                    WebResourceResponse response = loader.shouldInterceptRequest(request.getUrl());
                    if (response != null) return response;
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Offline only",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (stopped && ENTRY.equals(url)) view.evaluateJavascript("window.V2App&&V2App.pause()", null);
            }
        });
        web.loadUrl(ENTRY);
    }

    public final class Haptics {
        /** Only bundled local pages can load; this bridge exposes no files or other app APIs. */
        @JavascriptInterface public void pulse(int milliseconds) {
            final int duration = Math.max(0, Math.min(70, milliseconds));
            runOnUiThread(() -> {
                if (vibrator == null) return;
                if (duration == 0 || stopped || isFinishing()) { vibrator.cancel(); return; }
                if (!vibrator.hasVibrator()) return;
                if (Build.VERSION.SDK_INT >= 26)
                    vibrator.vibrate(VibrationEffect.createOneShot(duration, VibrationEffect.DEFAULT_AMPLITUDE));
                else vibrator.vibrate(duration);
            });
        }
    }

    @Override public void onBackPressed() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("Boolean(window.V2App&&V2App.back())", handled -> {
            if (!"true".equals(handled) && !isFinishing()) finish();
        });
    }
    @Override protected void onPause() {
        stopped = true;
        if (web != null) { web.evaluateJavascript("window.V2App&&V2App.pause()", null); web.onPause(); }
        if (vibrator != null) vibrator.cancel();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume(); stopped = false;
        if (web != null) { web.onResume(); web.evaluateJavascript("window.V2App&&V2App.resume()", null); }
    }
    @Override protected void onDestroy() {
        if (vibrator != null) vibrator.cancel();
        if (web != null) { web.removeJavascriptInterface("Virus2Haptics"); web.stopLoading(); web.destroy(); web = null; }
        super.onDestroy();
    }
}
