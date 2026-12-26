package com.hamzahkojai.timelessjourney;

import android.app.LocaleManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Build;
import android.os.LocaleList;
import java.io.File;
import java.util.Locale;

/** The language of the app, Malay or English, chosen in its settings. The phone's own language only decides it on a new install. */
final class Words {

    private static volatile boolean english = false;

    private Words() {}

    /** Runs before anything else in the app, also when a widget or a reminder starts it. */
    static void load(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences("app", Context.MODE_PRIVATE);
        String lang = p.getString("lang", null);
        if (lang == null) {
            // A journal from before there was a choice stays in Malay.
            boolean old = new File(ctx.getFilesDir(), "journal/data/settings.json").exists();
            lang = first(old, Locale.getDefault().getLanguage());
            p.edit().putString("lang", lang).apply();
        }
        english = lang.equals("en");
        tellPhone(ctx);
    }

    static String first(boolean old, String phone) {
        return old || phone.equals("ms") || phone.equals("in") || phone.equals("id") ? "ms" : "en";
    }

    static void set(Context ctx, String lang) {
        english = "en".equals(lang);
        ctx.getSharedPreferences("app", Context.MODE_PRIVATE).edit().putString("lang", lang()).commit();
        tellPhone(ctx);
    }

    /** From Android 13 the phone uses it for the names of shortcuts and widgets too. */
    private static void tellPhone(Context ctx) {
        if (Build.VERSION.SDK_INT < 33) return;
        LocaleManager m = ctx.getSystemService(LocaleManager.class);
        LocaleList want = LocaleList.forLanguageTags(tag());
        if (!want.equals(m.getApplicationLocales())) m.setApplicationLocales(want);
    }

    static String lang() {
        return english ? "en" : "ms";
    }

    /** With the country, so that dates are typed day first. */
    private static String tag() {
        return lang() + "-MY";
    }

    static String t(String ms, String en) {
        return english ? en : ms;
    }

    /** The same context, with strings.xml in the language of the app. */
    static Context in(Context ctx) {
        Configuration c = new Configuration(ctx.getResources().getConfiguration());
        c.setLocale(Locale.forLanguageTag(tag()));
        return ctx.createConfigurationContext(c);
    }
}
