package com.hamzahkojai.timelessjourney;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Says so on the morning a letter may be opened. A letter can wait for years, so the days are worked out again after every restart. */
public class LetterReceiver extends BroadcastReceiver {

    private static final String PREFS = "letters";
    private static final String CHANNEL = "letters";
    private static final int HOUR = 9;

    @Override
    public void onReceive(Context ctx, Intent intent) {
        long now = System.currentTimeMillis();
        SharedPreferences p = prefs(ctx);
        try {
            JSONArray list = new JSONArray(p.getString("list", "[]"));
            Set<String> told = new HashSet<>(p.getStringSet("told", new HashSet<>()));
            for (int i = 0; i < list.length(); i++) {
                JSONObject l = list.getJSONObject(i);
                if (morning(l.getString("day")) <= now && told.add(key(l))) show(ctx, l);
            }
            p.edit().putStringSet("told", told).commit();
        } catch (JSONException ignored) {} // The app writes the list again each time it opens.
        schedule(ctx);
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** A letter that is put off to a later day is told about again. */
    private static String key(JSONObject l) throws JSONException {
        return l.getString("id") + "@" + l.getString("day");
    }

    /** Takes the list from the app. The app itself shows what is already here, so that needs no notification. */
    static void keep(Context ctx, String json) {
        try {
            JSONArray list = new JSONArray(json);
            Set<String> told = new HashSet<>();
            Set<String> before = prefs(ctx).getStringSet("told", new HashSet<>());
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            Set<String> waiting = new HashSet<>();
            for (int i = 0; i < list.length(); i++) {
                JSONObject l = list.getJSONObject(i);
                if (morning(l.getString("day")) <= System.currentTimeMillis()) {
                    told.add(key(l));
                    waiting.add(key(l));
                }
            }
            // One that was opened or deleted has nothing left to say.
            for (String k : before) if (!waiting.contains(k)) nm.cancel(k.split("@")[0], 1);
            prefs(ctx).edit().putString("list", json).putStringSet("told", told).commit();
        } catch (JSONException e) {
            throw new IllegalArgumentException(e);
        }
        schedule(ctx);
    }

    private static void schedule(Context ctx) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 3, new Intent(ctx, LetterReceiver.class).setAction("letter"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        long at = next(prefs(ctx).getString("list", "[]"), System.currentTimeMillis());
        if (at < Long.MAX_VALUE) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }

    /** The first morning after now on which a letter may be opened. */
    static long next(String json, long now) {
        long first = Long.MAX_VALUE;
        try {
            JSONArray list = new JSONArray(json);
            for (int i = 0; i < list.length(); i++) {
                long at = morning(list.getJSONObject(i).getString("day"));
                if (at > now) first = Math.min(first, at);
            }
        } catch (JSONException ignored) {}
        return first;
    }

    static long morning(String day) {
        String[] d = day.split("-");
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(Integer.parseInt(d[0]), Integer.parseInt(d[1]) - 1, Integer.parseInt(d[2]), HOUR, 0);
        return c.getTimeInMillis();
    }

    private static void show(Context ctx, JSONObject l) throws JSONException {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, Words.t("Surat untuk masa depan", "Letters to the future"), NotificationManager.IMPORTANCE_DEFAULT));
        String id = l.getString("id");
        Intent open = new Intent(ctx, MainActivity.class).setAction("letter").putExtra("id", id);
        PendingIntent tap = PendingIntent.getActivity(ctx, id.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        nm.notify(
            id,
            1,
            new Notification.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setColor(0xFFFFC24B)
                .setContentTitle(l.getString("title"))
                .setContentText(l.getString("text"))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .build()
        );
    }
}
