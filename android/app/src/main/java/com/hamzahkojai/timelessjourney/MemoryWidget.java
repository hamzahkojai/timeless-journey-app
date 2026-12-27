package com.hamzahkojai.timelessjourney;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** An old photo and today's question on the home screen. */
public class MemoryWidget extends AppWidgetProvider {

    static final String PREFS = "widget";
    private static final String SHUFFLE = "shuffle";
    private static final String[] MONTHS = { "Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogos", "Sep", "Okt", "Nov", "Dis" };
    private static final String[] MONTHS_EN = { "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" };

    static final class Memory {

        String id;
        File picture;
        LocalDate day;
        String title;
    }

    static int[] ids(Context ctx) {
        return AppWidgetManager.getInstance(ctx).getAppWidgetIds(new ComponentName(ctx, MemoryWidget.class));
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        later(ctx, true);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (SHUFFLE.equals(intent.getAction())) later(ctx, true);
        else super.onReceive(ctx, intent);
    }

    private void later(Context ctx, boolean fresh) {
        PendingResult wait = goAsync();
        new Thread(() -> {
            try {
                draw(ctx, fresh);
            } finally {
                if (wait != null) wait.finish();
            }
        })
            .start();
    }

    /** Draws every widget. Unless a fresh photo is asked for, the one that is up stays while its entry does. */
    static void draw(Context ctx, boolean fresh) {
        if (ids(ctx).length == 0) return;
        RemoteViews v;
        try {
            v = view(ctx, fresh);
        } catch (Exception | OutOfMemoryError e) {
            v = blank(ctx);
        }
        AppWidgetManager.getInstance(ctx).updateAppWidget(new ComponentName(ctx, MemoryWidget.class), v);
    }

    /** The home screen fills in a layout's own words in the language of the phone, so each is set here. */
    private static RemoteViews blank(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_memory);
        Context in = Words.in(ctx);
        v.setTextViewText(R.id.ask_name, in.getString(R.string.widget_ask));
        v.setContentDescription(R.id.shuffle, in.getString(R.string.widget_shuffle));
        return v;
    }

    static RemoteViews view(Context ctx, boolean fresh) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews v = blank(ctx);

        LocalDate today = LocalDate.now();
        // The app moves on to the next question when it is opened on a new day.
        String question = p.getString(today.toString().equals(p.getString("day", "")) ? "today" : "next", "What happened today?");
        v.setTextViewText(R.id.question, question);
        Intent write = new Intent(ctx, MainActivity.class).setAction("write").putExtra("prompt", question);
        v.setOnClickPendingIntent(R.id.ask, tap(ctx, 10, write));

        Memory m = null;
        Bitmap b = null;
        if (p.getBoolean("photos", false)) {
            List<Memory> all = memories(new File(ctx.getFilesDir(), "journal"));
            m = choose(all, fresh ? null : p.getString("shown", null), today, new Random());
            if (m != null) b = BitmapFactory.decodeFile(m.picture.getPath());
        }
        if (b == null) {
            v.setViewVisibility(R.id.photo, View.GONE);
            v.setViewVisibility(R.id.empty, View.VISIBLE);
            v.setViewVisibility(R.id.shuffle, View.GONE);
            v.setTextViewText(R.id.caption, "Timeless Journey");
            v.setOnClickPendingIntent(R.id.memory, tap(ctx, 11, new Intent(ctx, MainActivity.class).setAction(Intent.ACTION_MAIN)));
            return v;
        }
        p.edit().putString("shown", m.picture.getName()).apply();
        v.setViewVisibility(R.id.photo, View.VISIBLE);
        v.setViewVisibility(R.id.empty, View.GONE);
        v.setViewVisibility(R.id.shuffle, View.VISIBLE);
        v.setImageViewBitmap(R.id.photo, b);
        v.setTextViewText(R.id.caption, caption(m, today));
        v.setOnClickPendingIntent(R.id.memory, tap(ctx, 11, new Intent(ctx, MainActivity.class).setAction("entry").putExtra("id", m.id)));
        Intent shuffle = new Intent(ctx, MemoryWidget.class).setAction(SHUFFLE);
        v.setOnClickPendingIntent(R.id.shuffle, PendingIntent.getBroadcast(ctx, 12, shuffle, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    private static PendingIntent tap(Context ctx, int code, Intent i) {
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static String caption(Memory m, LocalDate today) {
        String day = m.day.getDayOfMonth() + " " + (Words.lang().equals("en") ? MONTHS_EN : MONTHS)[m.day.getMonthValue() - 1] + " " + m.day.getYear();
        int years = today.getYear() - m.day.getYear();
        if (sameDay(m.day, today)) day = Words.t("Hari ni, " + years + " tahun lepas", "Today, " + years + (years == 1 ? " year ago" : " years ago"));
        return m.title.isEmpty() ? day : day + "\n" + m.title;
    }

    private static boolean sameDay(LocalDate a, LocalDate today) {
        return a.getYear() < today.getYear() && a.getMonthValue() == today.getMonthValue() && a.getDayOfMonth() == today.getDayOfMonth();
    }

    /** The one that is up, else one from this day in another year, else any but the last. */
    static Memory choose(List<Memory> all, String keep, LocalDate today, Random dice) {
        if (keep != null) for (Memory m : all) if (m.picture.getName().equals(keep)) return m;
        List<Memory> then = new ArrayList<>();
        for (Memory m : all) if (sameDay(m.day, today)) then.add(m);
        List<Memory> from = then.isEmpty() || dice.nextInt(3) == 0 ? all : then;
        return from.isEmpty() ? null : from.get(dice.nextInt(from.size()));
    }

    /** The entry's own photos, or else the pictures of its links, as in the app. */
    private static JSONArray shown(JSONObject e) throws JSONException {
        JSONArray own = e.optJSONArray("media"), links = e.optJSONArray("links"), out = new JSONArray();
        for (int i = 0; own != null && i < own.length(); i++) if (!"audio".equals(own.getJSONObject(i).optString("kind"))) return own;
        for (int i = 0; links != null && i < links.length(); i++) {
            JSONObject m = links.getJSONObject(i).optJSONObject("media");
            if (m != null) out.put(m);
        }
        return out;
    }

    static List<Memory> memories(File root) {
        List<Memory> out = new ArrayList<>();
        File[] docs = new File(root, "data/entries").listFiles((d, n) -> n.endsWith(".json"));
        if (docs == null) return out;
        for (File f : docs) {
            try {
                JSONObject e = new JSONObject(new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8));
                if (e.optLong("deletedAt") > 0) continue;
                JSONArray media = shown(e);
                for (int i = 0; i < media.length(); i++) {
                    JSONObject x = media.getJSONObject(i);
                    String thumb = x.optString("thumb");
                    if (thumb.isEmpty() || "audio".equals(x.optString("kind"))) continue;
                    Memory m = new Memory();
                    m.picture = new File(new File(root, "thumbs"), new File(thumb).getName());
                    if (!m.picture.exists()) continue;
                    m.id = e.getString("id");
                    m.day = Instant.ofEpochMilli(e.getLong("at")).atZone(ZoneId.systemDefault()).toLocalDate();
                    m.title = e.optString("title").trim();
                    if (m.title.isEmpty()) m.title = e.optString("text").trim().split("\n")[0];
                    out.add(m);
                }
            } catch (Exception ignored) {
                // One page that can't be read must not empty the widget.
            }
        }
        return out;
    }
}
