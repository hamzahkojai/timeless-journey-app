package com.hamzahkojai.timelessjourney;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.JSObject;

import org.json.JSONException;
import org.json.JSONTokener;

import java.util.function.Consumer;

/**
 * A saved link, opened inside the app so the writer can take the picture they see. For sites that show their pages
 * only to a person: whatever such a site asks first, the writer answers it. Used on the main thread.
 */
final class PagePick {

    private static final int NAVY = 0xFF15263A, DEEP = 0xFF101E2E, INK = 0xFFF8F1E4, SOFT = 0xFFB3C0CF, GOLD = 0xFFF2C979;
    /** The picture that takes up most of the screen right now, whether it is an image or the background of something. */
    private static final String READ = "(function(){try{"
        + "var best='',size=0,W=innerWidth,H=innerHeight;"
        + "function see(e,u){if(!/^https?:/.test(u||''))return;var b=e.getBoundingClientRect(),"
        + "w=Math.min(b.right,W)-Math.max(b.left,0),h=Math.min(b.bottom,H)-Math.max(b.top,0);"
        + "if(w>0&&h>0&&b.width>=100&&b.height>=80&&w*h>size){size=w*h;best=u}}"
        + "[].forEach.call(document.images,function(i){if(i.naturalWidth>=120)see(i,i.currentSrc||i.src)});"
        + "if(!best)[].forEach.call(document.querySelectorAll('div,span,a,section,figure'),function(e){"
        + "var m=/url\\([\"']?(https?:[^\"')]+)/.exec(getComputedStyle(e).backgroundImage);if(m)see(e,m[1])});"
        + "var t=document.createElement('title');t.textContent=document.title;"
        + "return JSON.stringify({url:location.href,text:t.outerHTML,image:best})"
        + "}catch(e){return ''}})()";

    private final Activity activity;
    private final Consumer<JSObject> done;
    private final Dialog dialog;
    private final WebView web;
    private final TextView where;
    private boolean over;

    @SuppressLint("SetJavaScriptEnabled")
    PagePick(Activity activity, String address, Consumer<JSObject> done) {
        this.activity = activity;
        this.done = done;
        dialog = new Dialog(activity, android.R.style.Theme_Material_NoActionBar) {
            @SuppressWarnings("deprecation")
            @Override
            public void onBackPressed() {
                back();
            }
        };
        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundColor(NAVY);

        LinearLayout bar = new LinearLayout(activity);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        TextView shut = words("✕", 20, INK);
        shut.setGravity(Gravity.CENTER);
        shut.setContentDescription(Words.t("Tutup", "Close"));
        shut.setOnClickListener((v) -> finish(null));
        bar.addView(shut, new LinearLayout.LayoutParams(px(52), px(52)));
        where = words("", 15, SOFT);
        where.setSingleLine();
        where.setEllipsize(TextUtils.TruncateAt.END);
        bar.addView(where, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        box.addView(bar);

        web = new WebView(activity);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                // A page that wants to open its own app stays where it is.
                String scheme = r.getUrl().getScheme();
                return !"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme);
            }

            @Override
            public void onPageStarted(WebView v, String url, Bitmap icon) {
                show(url);
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                finish(null);
                return true;
            }
        });
        box.addView(web, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));

        LinearLayout foot = new LinearLayout(activity);
        foot.setOrientation(LinearLayout.VERTICAL);
        foot.setBackgroundColor(DEEP);
        foot.setPadding(px(18), px(10), px(18), px(12));
        TextView hint = words(Words.t("Tunggu gambar keluar, kemudian tekan butang ni.", "Wait until you see the picture, then tap the button."), 14, SOFT);
        hint.setGravity(Gravity.CENTER);
        foot.addView(hint);
        TextView take = words(Words.t("Guna gambar ni", "Use this picture"), 17, 0xFF2A1D08);
        take.setTypeface(null, android.graphics.Typeface.BOLD);
        take.setGravity(Gravity.CENTER);
        GradientDrawable gold = new GradientDrawable();
        gold.setColor(GOLD);
        gold.setCornerRadius(px(26));
        take.setBackground(gold);
        take.setOnClickListener((v) -> take());
        LinearLayout.LayoutParams wide = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, px(52));
        wide.topMargin = px(8);
        foot.addView(take, wide);
        box.addView(foot);

        // The app draws behind the system's bars, so this keeps clear of them and of the keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(box, (v, all) -> {
            Insets i = all.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        dialog.setContentView(box);
        dialog.setOnCancelListener((d) -> finish(null));
        Window w = dialog.getWindow();
        if (w != null) {
            w.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT);
            w.setBackgroundDrawable(new ColorDrawable(NAVY));
            w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        }
        dialog.show();
        show(address);
        web.loadUrl(address);
    }

    private int px(int dp) {
        return Math.round(dp * activity.getResources().getDisplayMetrics().density);
    }

    private TextView words(String text, int size, int color) {
        TextView v = new TextView(activity);
        v.setText(text);
        v.setTextSize(size);
        v.setTextColor(color);
        return v;
    }

    private void show(String url) {
        String host = Uri.parse(url == null ? "" : url).getHost();
        where.setText(host == null ? "" : host);
    }

    private void back() {
        if (web.canGoBack()) web.goBack();
        else finish(null);
    }

    private void take() {
        web.evaluateJavascript(READ, (raw) -> {
            if (over) return;
            try {
                Object text = new JSONTokener(raw).nextValue();
                if (text instanceof String && !((String) text).isEmpty()) {
                    JSObject r = new JSObject((String) text);
                    if (!r.getString("image", "").isEmpty()) {
                        finish(r);
                        return;
                    }
                }
            } catch (JSONException ignored) {}
            Toast.makeText(activity, Words.t("Belum nampak gambar atas skrin ni.", "There's no picture on the screen yet."), Toast.LENGTH_SHORT).show();
        });
    }

    /** With nothing, the writer closed it. */
    void finish(JSObject result) {
        if (over) return;
        over = true;
        web.stopLoading();
        if (dialog.isShowing()) dialog.dismiss();
        web.destroy();
        done.accept(result);
    }
}
