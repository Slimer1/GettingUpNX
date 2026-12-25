package com.furthestfield.game;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Shows the game full screen and keeps its save. The game asks for no permissions and never goes online. */
public class MainActivity extends Activity {
    private WebView web;

    /** What the game can ask of the phone. */
    private static class Bridge {
        private final SharedPreferences prefs;
        Bridge(Context c) { prefs = c.getSharedPreferences("save", MODE_PRIVATE); }
        @JavascriptInterface public String load() { return prefs.getString("game", null); }
        @JavascriptInterface public void save(String text) { prefs.edit().putString("game", text).apply(); }
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(13, 26, 31));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(getApplicationContext()), "Native");
        web.setWebViewClient(new WebViewClient() {
            // Nothing in the game links out, so nothing may navigate away from it.
            @Override public boolean shouldOverrideUrlLoading(WebView v, android.webkit.WebResourceRequest r) { return !r.getUrl().toString().startsWith("file:///android_asset/"); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { web = null; v.destroy(); recreate(); return true; }
        });
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override protected void onPause() {
        // Give the game a moment to save before its clock stops.
        if (web != null) { final WebView w = web; w.evaluateJavascript("window.gamePause&&gamePause(true)", v -> { if (!isTop) w.onPause(); }); }
        isTop = false;
        super.onPause();
    }
    private boolean isTop;
    @Override protected void onResume() {
        super.onResume();
        isTop = true;
        if (web != null) { web.onResume(); web.evaluateJavascript("window.gamePause&&gamePause(false)", null); }
    }

    @Override public void onBackPressed() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("window.gameBack?gameBack():false", v -> { if (!"true".equals(v)) moveTaskToBack(true); });
    }

    @Override protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
