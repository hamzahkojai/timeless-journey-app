package com.hamzahkojai.timelessjourney;

import static org.junit.Assert.*;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Shader;
import android.net.Uri;
import android.view.View;
import android.widget.FrameLayout;
import androidx.core.content.FileProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** What only a real Android can answer: the backup that makes itself, and the widget. Clears the journal on the device it runs on. */
@RunWith(AndroidJUnit4.class)
public class PhoneTest {

    private Context ctx;
    private File root;

    @Before
    public void journal() throws Exception {
        ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        root = new File(ctx.getFilesDir(), "journal");
        BackupZip.deleteTree(root);
        AutoBackup.prefs(ctx).edit().clear().commit();
        ctx.getSharedPreferences(MemoryWidget.PREFS, Context.MODE_PRIVATE).edit().clear().commit();
        LocalDate then = LocalDate.now().minusYears(1);
        long at = then.atTime(12, 0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        put("data/entries/e1.json", "{\"id\":\"e1\",\"at\":" + at + ",\"title\":\"Petang di pantai\",\"text\":\"\",\"media\":[{\"kind\":\"image\",\"file\":\"m1.jpg\",\"thumb\":\"t_m1.jpg\"}]}");
        put("data/books/b1.json", "{\"id\":\"b1\"}");
        put("media/m1.jpg", "gambar");
        Bitmap b = Bitmap.createBitmap(720, 540, Bitmap.Config.ARGB_8888);
        Paint sky = new Paint();
        sky.setShader(new LinearGradient(0, 0, 0, 540, 0xFF3F7FC4, 0xFFFFC27A, Shader.TileMode.CLAMP));
        new Canvas(b).drawPaint(sky);
        new File(root, "thumbs").mkdirs();
        try (FileOutputStream out = new FileOutputStream(new File(root, "thumbs/t_m1.jpg"))) {
            b.compress(Bitmap.CompressFormat.JPEG, 85, out);
        }
    }

    private void put(String name, String text) throws IOException {
        File f = new File(root, name);
        f.getParentFile().mkdirs();
        Files.write(f.toPath(), text.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    public void backupWritesOverItself() throws Exception {
        File zip = new File(root, "media/auto.zip.tmp");
        zip.createNewFile();
        Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", zip);
        SharedPreferences p = AutoBackup.prefs(ctx);
        p.edit().putString("uri", uri.toString()).putBoolean("cloud", true).commit();
        AutoBackup.run(ctx, false, (task, d, t) -> {});
        assertNull(p.getString("error", null));
        assertEquals(1, p.getInt("entries", 0));
        assertEquals(4, BackupZip.verify(new FileInputStream(zip), (d, t) -> {}));

        long first = zip.lastModified();
        Thread.sleep(1100);
        AutoBackup.run(ctx, false, (task, d, t) -> {});
        assertEquals("nothing new, nothing written", first, zip.lastModified());

        new File(root, "data/entries/e1.json").delete();
        AutoBackup.run(ctx, false, (task, d, t) -> {});
        assertEquals("shorter than before, and still whole", 3, BackupZip.verify(new FileInputStream(zip), (d, t) -> {}));

        AutoBackup.schedule(ctx);
        JobInfo job = ctx.getSystemService(JobScheduler.class).getPendingJob(1);
        assertTrue(job.isPersisted() && job.isPeriodic());

        zip.delete();
        p.edit().putString("uri", uri + "/gone").commit();
        try {
            AutoBackup.run(ctx, true, (task, d, t) -> {});
            fail("there is no such file");
        } catch (Exception expected) {
            assertNotNull(p.getString("error", null));
        }
        p.edit().clear().commit();
        AutoBackup.schedule(ctx);
        assertNull(ctx.getSystemService(JobScheduler.class).getPendingJob(1));
    }

    @Test
    public void widgetDraws() throws Exception {
        SharedPreferences p = ctx.getSharedPreferences(MemoryWidget.PREFS, Context.MODE_PRIVATE);
        p.edit().putString("day", LocalDate.now().toString()).putString("today", "What did you see today that was free but priceless?").putString("next", "Next").putBoolean("photos", true).commit();
        draw("photo", 720, 600);
        assertEquals("t_m1.jpg", p.getString("shown", null));
        p.edit().putBoolean("photos", false).putString("day", "2020-01-01").commit();
        draw("plain", 480, 420);
        draw("two", CaptureWidget.view(ctx), 640, 300);
        draw("two-small", CaptureWidget.view(ctx), 480, 200);
    }

    /** A photo and a video from the camera screen, with words, must wait there until the journal takes them. */
    @Test
    public void cameraKeepsWhatItCaught() throws Exception {
        String pkg = ctx.getPackageName();
        for (String p : new String[] { "CAMERA", "RECORD_AUDIO" }) InstrumentationRegistry.getInstrumentation().getUiAutomation().grantRuntimePermission(pkg, "android.permission." + p);
        CaptureActivity.prefs(ctx).edit().clear().commit();
        android.content.Intent open = new android.content.Intent(ctx, CaptureActivity.class).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
        CaptureActivity a = (CaptureActivity) InstrumentationRegistry.getInstrumentation().startActivitySync(open);
        Thread.sleep(15000);
        tap(a, R.id.shutter);
        until(1);
        see(a, "photo", 0);
        tap(a, R.id.video);
        Thread.sleep(8000);
        tap(a, R.id.shutter);
        android.widget.TextView clock = a.findViewById(R.id.clock);
        for (int i = 0; i < 120 && clock.getText().toString().compareTo("0:03") < 0; i++) Thread.sleep(1000);
        see(a, "film", 0);
        tap(a, R.id.shutter);
        until(2);
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> ((android.widget.EditText) a.findViewById(R.id.words)).setText("Petang ni redup je"));
        Thread.sleep(3000);
        see(a, "both", 0);
        see(a, "keyboard", 620);
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> InstrumentationRegistry.getInstrumentation().callActivityOnPause(a));
        assertEquals("Petang ni redup je", CaptureActivity.prefs(ctx).getString("text", ""));
        for (String name : CaptureActivity.waiting(ctx)) assertTrue(name, new File(root, "media/" + name).length() > 1000);
        a.finish();
    }

    /** Listens to an empty room, so it must end without words and without an error. */
    @Test
    public void listensAndEnds() throws Exception {
        InstrumentationRegistry.getInstrumentation().getUiAutomation().grantRuntimePermission(ctx.getPackageName(), "android.permission.RECORD_AUDIO");
        java.util.concurrent.CountDownLatch done = new java.util.concurrent.CountDownLatch(1);
        StringBuilder said = new StringBuilder();
        Talk t = new Talk(
            ctx,
            new Talk.Ear() {
                @Override
                public void heard(String text) {
                    said.append(text);
                }

                @Override
                public void end(String error) {
                    said.append(error == null ? "" : "ERROR " + error);
                    done.countDown();
                }
            }
        );
        t.start();
        Thread.sleep(5000);
        t.stop(true);
        assertTrue(done.await(15, java.util.concurrent.TimeUnit.MINUTES));
        assertEquals("", said.toString());
    }

    /** Needs a recording in 16 kHz mono at files/speech.wav in the app's own outside folder. Without one it does nothing. */
    @Test
    public void writesWhatIsSaid() throws Exception {
        File wav = new File(ctx.getExternalFilesDir(null), "speech.wav");
        org.junit.Assume.assumeTrue(wav.exists() && Talk.possible(ctx));
        byte[] b = Files.readAllBytes(wav.toPath());
        java.nio.ShortBuffer s = java.nio.ByteBuffer.wrap(b, 44, b.length - 44).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer();
        float[] sound = new float[s.remaining()];
        for (int i = 0; i < sound.length; i++) sound[i] = s.get(i) / 32768f;
        long at = Talk.open(ctx.getApplicationInfo().nativeLibraryDir, Talk.model(ctx).getPath());
        assertTrue(at != 0);
        Talk.stopNow(false);
        long from = System.currentTimeMillis();
        String text = Talk.clean(new String(Talk.words(at, sound, Talk.STYLE, 4), StandardCharsets.UTF_8));
        Talk.shut(at);
        android.util.Log.i("TalkTest", (System.currentTimeMillis() - from) / 1000 + " s: " + text);
        assertFalse(text.isEmpty());
    }

    @Test
    public void letterIsToldAboutOnce() throws Exception {
        InstrumentationRegistry.getInstrumentation().getUiAutomation().grantRuntimePermission(ctx.getPackageName(), "android.permission.POST_NOTIFICATIONS");
        android.app.NotificationManager nm = ctx.getSystemService(android.app.NotificationManager.class);
        android.content.SharedPreferences p = ctx.getSharedPreferences("letters", Context.MODE_PRIVATE);
        String here = "{\"id\":\"here\",\"day\":\"2020-02-03\",\"title\":\"Surat untuk aku dah sampai\",\"text\":\"x\"}";
        String far = "{\"id\":\"far\",\"day\":\"2090-02-03\",\"title\":\"t\",\"text\":\"x\"}";
        String list = "[" + here + "," + far + "]";
        assertEquals(LetterReceiver.morning("2090-02-03"), LetterReceiver.next(list, System.currentTimeMillis()));
        assertEquals(Long.MAX_VALUE, LetterReceiver.next("[" + here + "]", System.currentTimeMillis()));
        nm.cancelAll();
        // The day came while the app was closed.
        p.edit().clear().putString("list", list).commit();
        new LetterReceiver().onReceive(ctx, new Intent("letter"));
        Thread.sleep(3000);
        assertEquals(1, nm.getActiveNotifications().length);
        assertEquals("here", nm.getActiveNotifications()[0].getTag());
        assertNotNull(android.app.PendingIntent.getBroadcast(ctx, 3, new Intent(ctx, LetterReceiver.class).setAction("letter"), android.app.PendingIntent.FLAG_NO_CREATE | android.app.PendingIntent.FLAG_IMMUTABLE));
        // Swiped away, it doesn't come back after a restart.
        nm.cancelAll();
        Thread.sleep(1500);
        new LetterReceiver().onReceive(ctx, new Intent(Intent.ACTION_BOOT_COMPLETED));
        Thread.sleep(3000);
        assertEquals(0, nm.getActiveNotifications().length);
        // Opened in the app, its notification goes.
        p.edit().putStringSet("told", new java.util.HashSet<>()).commit();
        new LetterReceiver().onReceive(ctx, new Intent("letter"));
        Thread.sleep(3000);
        assertEquals(1, nm.getActiveNotifications().length);
        LetterReceiver.keep(ctx, "[" + far + "]");
        Thread.sleep(3000);
        assertEquals(0, nm.getActiveNotifications().length);
        p.edit().clear().commit();
    }

    /** Needs a "film" folder in the app's own outside folder: a.jpg, a.png, b.jpg, clip.mp4 and song.mp3. Without it, it does nothing. */
    @Test
    public void filmIsMade() throws Exception {
        File in = new File(ctx.getExternalFilesDir(null), "film");
        org.junit.Assume.assumeTrue(in.exists());
        FilmMaker.patience = 840_000;
        for (String song : new String[] { "song.mp3", null }) {
            java.util.List<FilmMaker.Scene> scenes = new java.util.ArrayList<>();
            for (String name : new String[] { "a.jpg", "clip.mp4", "b.jpg" }) {
                FilmMaker.Scene s = new FilmMaker.Scene();
                s.file = new File(in, name);
                s.clip = name.endsWith("mp4");
                if (!name.startsWith("b")) s.over = new File(in, "a.png");
                s.ms = 1500;
                scenes.add(s);
            }
            File out = new File(in, song == null ? "quiet.mp4" : "sung.mp4");
            java.util.concurrent.CountDownLatch done = new java.util.concurrent.CountDownLatch(1);
            FilmMaker f = new FilmMaker();
            InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> f.start(ctx, scenes, song == null ? null : new File(in, song), 500, 360, 640, out, new FilmMaker.Watcher() {
                @Override
                public void progress(int percent) {}

                @Override
                public void end(File film) {
                    done.countDown();
                }
            }));
            assertTrue("in time", done.await(15, java.util.concurrent.TimeUnit.MINUTES));
            assertTrue("made", out.length() > 10000);
        }
    }

    private void tap(CaptureActivity a, int id) {
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> a.findViewById(id).performClick());
    }

    private void until(int count) throws Exception {
        for (int i = 0; i < 90 && CaptureActivity.waiting(ctx).size() < count; i++) Thread.sleep(1000);
        assertEquals(count, CaptureActivity.waiting(ctx).size());
    }

    /** Drawn by hand, because a screenshot is black on an emulator without a graphics card. */
    private void see(CaptureActivity a, String name, int shorter) throws Exception {
        View v = a.findViewById(R.id.root);
        Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight() - shorter, Bitmap.Config.ARGB_8888);
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            androidx.camera.view.PreviewView preview = a.findViewById(R.id.preview);
            Bitmap live = preview.getBitmap();
            if (live != null) preview.setForeground(new android.graphics.drawable.BitmapDrawable(a.getResources(), live));
            v.measure(View.MeasureSpec.makeMeasureSpec(b.getWidth(), View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(b.getHeight(), View.MeasureSpec.EXACTLY));
            v.layout(0, 0, b.getWidth(), b.getHeight());
            v.draw(new Canvas(b));
            preview.setForeground(null);
            v.requestLayout();
        });
        try (FileOutputStream out = new FileOutputStream(new File(ctx.getExternalFilesDir(null), "camera-" + name + ".png"))) {
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
    }

    private void draw(String name, int w, int h) throws Exception {
        draw(name, MemoryWidget.view(ctx, true), w, h);
    }

    private void draw(String name, android.widget.RemoteViews views, int w, int h) throws Exception {
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            FrameLayout home = new FrameLayout(ctx);
            View v = views.apply(ctx, home);
            home.addView(v);
            home.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
            home.layout(0, 0, w, h);
            home.draw(new Canvas(b));
        });
        try (FileOutputStream out = new FileOutputStream(new File(ctx.getExternalFilesDir(null), "widget-" + name + ".png"))) {
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
    }
}
