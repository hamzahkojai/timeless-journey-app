package com.hamzahkojai.timelessjourney;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    /** Started from the icon, and not brought back by Android. */
    boolean fresh;

    /** After an update, the screens must come from this version and never from what the last one kept. */
    private void clearOldPages() {
        SharedPreferences seen = getSharedPreferences("app", MODE_PRIVATE);
        if (seen.getInt("version", 0) == BuildConfig.VERSION_CODE) return;
        // Not made with the activity: that would build its window before the theme is set, with a title bar on top.
        WebView page = new WebView(getApplicationContext());
        page.clearCache(true);
        page.destroy();
        seen.edit().putInt("version", BuildConfig.VERSION_CODE).apply();
    }

    @Override
    protected void attachBaseContext(Context base) {
        super.attachBaseContext(Words.in(base));
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        Intent from = getIntent();
        fresh = savedInstanceState == null && from != null && from.hasCategory(Intent.CATEGORY_LAUNCHER);
        registerPlugin(JournalPlugin.class);
        clearOldPages();
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Until a video's first frame is ready, Android draws a big grey play button over it. Draw nothing instead.
        getBridge()
            .getWebView()
            .setWebChromeClient(
                new BridgeWebChromeClient(getBridge()) {
                    @Override
                    public Bitmap getDefaultVideoPoster() {
                        return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
                    }
                }
            );
        // Lets a song preview start when an entry opens.
        getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
        // Android may stop the page to free memory, for example while the camera is open. Start it again
        // instead of crashing: the draft and the new photo are picked up on the way in.
        getBridge()
            .addWebViewListener(
                new WebViewListener() {
                    @Override
                    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                        recreate();
                        return true;
                    }
                }
            );
    }
}
