package com.hamzahkojai.timelessjourney;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONException;
import org.json.JSONObject;

/** Writes the backup again every few days, over one file in a place the writer chose, such as Google Drive. */
public class AutoBackup extends JobService {

    static final String PREFS = "autobackup";
    private static final int JOB = 1;
    private static final int NOTE = 2;
    private static final long DAY = 24 * 60 * 60 * 1000L;
    private static final Object ONE_AT_A_TIME = new Object();

    /** Thrown from inside the copy, which is the only way to stop it. */
    private static final class Stopped extends RuntimeException {}

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Looks once a day, so that a backup missed for want of Wi-Fi is made the next day and not the next week. */
    static void schedule(Context ctx) {
        JobScheduler jobs = ctx.getSystemService(JobScheduler.class);
        SharedPreferences p = prefs(ctx);
        if (p.getString("uri", null) == null) {
            jobs.cancel(JOB);
            return;
        }
        int network = !p.getBoolean("cloud", false)
            ? JobInfo.NETWORK_TYPE_NONE
            : p.getBoolean("wifi", true) ? JobInfo.NETWORK_TYPE_UNMETERED : JobInfo.NETWORK_TYPE_ANY;
        jobs.schedule(
            new JobInfo.Builder(JOB, new ComponentName(ctx, AutoBackup.class))
                .setPeriodic(DAY)
                .setPersisted(true)
                .setRequiresBatteryNotLow(true)
                .setRequiredNetworkType(network)
                .build()
        );
    }

    private AtomicBoolean stop = new AtomicBoolean();

    @Override
    public boolean onStartJob(JobParameters params) {
        SharedPreferences p = prefs(this);
        // A little early is better than a day late.
        if (System.currentTimeMillis() - p.getLong("ok", 0) < p.getInt("days", 7) * DAY - DAY / 4) return false;
        AtomicBoolean mine = new AtomicBoolean();
        stop = mine;
        new Thread(() -> {
            boolean again = false;
            try {
                run(this, false, (task, d, t) -> {
                    if (mine.get()) throw new Stopped();
                });
            } catch (Stopped e) {
                return;
            } catch (Exception | OutOfMemoryError e) {
                again = true;
                warn(this);
            }
            jobFinished(params, again);
        })
            .start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        stop.set(true);
        return true;
    }

    interface Progress {
        void at(String task, long done, long total);
    }

    /** Makes the backup now, and reads it back. Unless forced, a journal that hasn't changed is left alone. */
    static void run(Context ctx, boolean force, Progress progress) throws Exception {
        synchronized (ONE_AT_A_TIME) {
            SharedPreferences p = prefs(ctx);
            String place = p.getString("uri", null);
            if (place == null) return;
            File root = new File(ctx.getFilesDir(), "journal");
            String print = fingerprint(new File(root, "data"));
            if (!force && print.equals(p.getString("print", "")) && p.getString("error", null) == null) {
                p.edit().putLong("ok", System.currentTimeMillis()).apply();
                return;
            }
            // Cleared when the backup is whole, so a phone that dies halfway still says so.
            p.edit().putString("error", Words.t("Backup terakhir terhenti sebelum siap.", "The last backup stopped before it finished.")).commit();
            try {
                Uri uri = Uri.parse(place);
                int entries = count(new File(root, "data/entries"));
                long[] size = { 0 };
                int written;
                try (OutputStream out = open(ctx, uri)) {
                    written = BackupZip.write(root, manifest(entries, count(new File(root, "data/books"))), out, (d, t) -> {
                        size[0] = d;
                        progress.at("export", d, t);
                    });
                }
                int back;
                try (InputStream in = ctx.getContentResolver().openInputStream(uri)) {
                    back = BackupZip.verify(in, (d, t) -> progress.at("verify", d, t));
                }
                if (back != written) throw new IOException(Words.t("Fail backup tak lengkap.", "The backup file is incomplete."));
                p.edit()
                    .remove("error")
                    .putLong("ok", System.currentTimeMillis())
                    .putLong("size", size[0])
                    .putInt("entries", entries)
                    .putString("print", print)
                    .commit();
                ctx.getSystemService(NotificationManager.class).cancel(NOTE);
            } catch (Stopped e) {
                throw e;
            } catch (SecurityException | FileNotFoundException e) {
                p.edit().putString("error", Words.t("Fail backup tak dapat dibuka. Mungkin dah dipadam atau dipindahkan. Pilih tempat baru.", "The backup file couldn't be opened. It may have been deleted or moved. Choose a new place.")).commit();
                throw e;
            } catch (Exception e) {
                p.edit().putString("error", e.getMessage() == null ? e.toString() : e.getMessage()).commit();
                throw e;
            }
        }
    }

    private static OutputStream open(Context ctx, Uri uri) throws IOException {
        try {
            return ctx.getContentResolver().openOutputStream(uri, "wt");
        } catch (FileNotFoundException | IllegalArgumentException | UnsupportedOperationException e) {
            // Some places know only the longer name for "empty it first".
            return ctx.getContentResolver().openOutputStream(uri, "rwt");
        }
    }

    static String manifest(int entries, int books) throws JSONException {
        return new JSONObject()
            .put("app", "timeless-journey")
            .put("version", 1)
            .put("exportedAt", Instant.now().toString())
            .put("entries", entries)
            .put("books", books)
            .toString(2);
    }

    private static int count(File dir) {
        String[] all = dir.list((d, n) -> n.endsWith(".json"));
        return all == null ? 0 : all.length;
    }

    /** Changes when anything is written, edited or removed. The settings are left out: they change every day by themselves. */
    static String fingerprint(File data) {
        long n = 0, last = 0, size = 0;
        for (String kind : new String[] { "entries", "books", "folders", "items", "letters" }) {
            File[] all = new File(data, kind).listFiles((d, name) -> name.endsWith(".json"));
            if (all == null) continue;
            for (File f : all) {
                n++;
                size += f.length();
                last = Math.max(last, f.lastModified());
            }
        }
        return n + "/" + size + "/" + last;
    }

    private static void warn(Context ctx) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("backup", Words.t("Masalah backup", "Backup problems"), NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(ctx, MainActivity.class).setAction("settings");
        String text = Words.t("Backup automatik tak menjadi. Tekan untuk tengok sebabnya.", "Automatic backup didn't work. Tap to see why.");
        nm.notify(
            NOTE,
            new Notification.Builder(ctx, "backup")
                .setSmallIcon(R.drawable.ic_stat)
                .setColor(0xFFFFC24B)
                .setContentTitle("Timeless Journey")
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(PendingIntent.getActivity(ctx, 3, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                .setAutoCancel(true)
                .build()
        );
    }
}
