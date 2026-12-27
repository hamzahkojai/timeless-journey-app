package com.hamzahkojai.timelessjourney;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.JSObject;

import org.json.JSONException;
import org.json.JSONTokener;

import java.util.function.Consumer;

/**
 * Opens a saved link in a browser nobody sees, for sites that only name their picture once their scripts have run,
 * or that turn away anything that isn't a browser. Used on the main thread.
 */
final class PageLook {

    private static final long LONGEST = 22_000;
    private static final long STEP = 700;
    /** What the page says about itself, and the biggest picture near its top. */
    private static final String READ = "(function(){try{"
        // A site's own logo stands for no page. Shopee's products have their pictures at one address, everything else there is dressing.
        + "function dull(u){return /(^|[^a-z])logo([^a-z]|$)|favicon|placeholder|default[-_.]?(share|og|image|thumb)/i.test(u)||(/(^|\\.)shopee\\./.test(location.hostname)&&!/susercontent\\.com/.test(u))}"
        + "var wall=/just a moment|attention required|checking your browser|verify you are human/i.test(document.title);"
        + "var head=[].map.call(document.querySelectorAll('meta[property],meta[name],meta[itemprop],link[rel~=image_src],script[type=\"application/ld+json\"]'),function(e){return e.outerHTML.length<60000?e.outerHTML:''}).join('\\n');"
        + "var best='',size=0;[].forEach.call(document.images,function(i){var b=i.getBoundingClientRect(),w=i.naturalWidth,h=i.naturalHeight,s=b.width*b.height;"
        + "if(/^https?:/.test(i.currentSrc||i.src)&&!dull(i.currentSrc||i.src)&&w>=240&&h>=160&&w/h<3.2&&h/w<2.4&&s>20000&&b.top+scrollY<1400&&s>size){size=s;best=i.currentSrc||i.src}});"
        + "var t=document.createElement('title');t.textContent=document.title;"
        + "return JSON.stringify({url:location.href,text:wall?'':t.outerHTML+head,image:wall?'':best,"
        + "named:!wall&&[].some.call(document.querySelectorAll('meta[property^=\"og:image\"],meta[name^=\"twitter:image\"]'),function(m){return /^(https?:)?\\//.test(m.content)&&!dull(m.content)}),done:!wall&&document.readyState==='complete'})"
        + "}catch(e){return ''}})()";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final WebView web;
    private final Consumer<JSObject> done;
    private final long start = SystemClock.uptimeMillis();
    private JSObject last;
    private int still;
    private boolean over;

    @SuppressLint("SetJavaScriptEnabled")
    PageLook(Activity activity, String address, Consumer<JSObject> done) {
        this.done = done;
        web = new WebView(activity);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setUseWideViewPort(true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                // A page that wants to open its own app stays where it is.
                String scheme = r.getUrl().getScheme();
                return !"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme);
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                finish();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView v, String url, String text, JsResult r) {
                r.cancel();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView v, String url, String text, JsResult r) {
                r.cancel();
                return true;
            }

            @Override
            public boolean onJsPrompt(WebView v, String url, String text, String value, JsPromptResult r) {
                r.cancel();
                return true;
            }

            @Override
            public boolean onJsBeforeUnload(WebView v, String url, String text, JsResult r) {
                r.confirm();
                return true;
            }
        });
        // Never shown, but a page lays itself out only when it has a size.
        float d = activity.getResources().getDisplayMetrics().density;
        int w = Math.round(412 * d), h = Math.round(1400 * d);
        web.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
        web.layout(0, 0, w, h);
        web.loadUrl(address);
        main.postDelayed(this::read, STEP);
    }

    private void read() {
        if (over) return;
        web.evaluateJavascript(READ, (raw) -> {
            if (over) return;
            boolean named = false, ready = false;
            try {
                Object text = new JSONTokener(raw).nextValue();
                if (text instanceof String && !((String) text).isEmpty()) {
                    JSObject r = new JSObject((String) text);
                    if (!r.getString("text", "").isEmpty()) last = r;
                    named = r.optBoolean("named");
                    ready = r.optBoolean("done") && !r.getString("image", "").isEmpty();
                }
            } catch (JSONException ignored) {}
            // A finished page gets a little longer to name its picture before its biggest one is taken.
            still = ready ? still + 1 : 0;
            if (named || still > 4) finish();
        });
        if (SystemClock.uptimeMillis() - start > LONGEST) finish();
        else main.postDelayed(this::read, STEP);
    }

    void finish() {
        if (over) return;
        over = true;
        main.removeCallbacksAndMessages(null);
        web.stopLoading();
        web.destroy();
        done.accept(last);
    }
}
