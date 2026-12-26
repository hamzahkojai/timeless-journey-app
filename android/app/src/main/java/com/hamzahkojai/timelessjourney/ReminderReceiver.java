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

/** The nudge to write, once or several times a day. Sets the next one each time it fires, and again after a restart. */
public class ReminderReceiver extends BroadcastReceiver {

    static final String PREFS = "reminder";
    private static final String CHANNEL = "daily";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) AutoBackup.schedule(ctx);
        if (!p.getBoolean("on", false)) return;
        if ("remind".equals(intent.getAction())) show(ctx, p);
        schedule(ctx);
    }

    private static void show(Context ctx, SharedPreferences p) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, Words.t("Peringatan menulis", "Writing reminder"), NotificationManager.IMPORTANCE_DEFAULT));
        String[] lines = p.getString("prompts", "What happened today?").split("\n");
        int turn = p.getInt("turn", 0);
        String line = lines[turn % lines.length];
        p.edit().putInt("turn", turn + 1).apply();
        Intent open = new Intent(ctx, MainActivity.class).setAction("write").putExtra("prompt", line);
        PendingIntent tap = PendingIntent.getActivity(ctx, 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        nm.notify(
            1,
            new Notification.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setColor(0xFFFFC24B)
                .setContentTitle("Timeless Journey")
                .setContentText(line)
                .setStyle(new Notification.BigTextStyle().bigText(line))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .build()
        );
    }

    static void schedule(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        PendingIntent pi = PendingIntent.getBroadcast(
            ctx,
            1,
            new Intent(ctx, ReminderReceiver.class).setAction("remind"),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        am.cancel(pi);
        if (!p.getBoolean("on", false)) return;
        // Until 1.5.2 there was one time, kept as an hour and a minute.
        String times = p.getString("times", String.valueOf(p.getInt("hour", 21) * 60 + p.getInt("minute", 0)));
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next(times, Calendar.getInstance()), pi);
    }

    /** The first of the times, in minutes after midnight, that comes after now. */
    static long next(String times, Calendar now) {
        long first = Long.MAX_VALUE;
        for (String t : times.split(",")) {
            int minutes = Integer.parseInt(t);
            Calendar c = (Calendar) now.clone();
            c.set(Calendar.HOUR_OF_DAY, minutes / 60);
            c.set(Calendar.MINUTE, minutes % 60);
            c.set(Calendar.SECOND, 0);
            c.set(Calendar.MILLISECOND, 0);
            if (!c.after(now)) c.add(Calendar.DATE, 1);
            first = Math.min(first, c.getTimeInMillis());
        }
        return first;
    }
}
