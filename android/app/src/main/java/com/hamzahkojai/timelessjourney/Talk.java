package com.hamzahkojai.timelessjourney;

import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Process;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.LinkedBlockingQueue;

/**
 * Turns speech into text on the phone itself, with whisper.cpp and a model trained on Malaysian speech.
 * One thread listens, another writes, so the words keep coming during a long story.
 */
class Talk {

    interface Ear {
        void heard(String text);

        /** Once, when everything has been written or it failed. */
        void end(String error);
    }

    /** Of the finished model. Everything was tried out with this one. */
    static final String SUM = "af8293bac9bc7d329f2f6819230fece379472be295b5f867dc3424d7d9d75acd";
    /** The model writes in the manner of what came before it. Without this it turns "aku" into "saya" and tidies everything. */
    static final String STYLE = "Aku dengan kau lepak je tadi, lepas tu wife aku cakap okay je kan. So at the same time aku busy gila dengan kerja, tapi memang best lah bro, last year pun macam tu.";
    private static final float[] END = new float[0];
    static final boolean ENGINE = engine();

    private final Context ctx;
    private final Ear ear;
    private final LinkedBlockingQueue<float[]> pieces = new LinkedBlockingQueue<>();
    private volatile boolean listening = true;
    private volatile boolean dropped = false;
    private volatile float level = 0;

    static native long open(String libs, String model);

    static native void shut(long at);

    static native void stopNow(boolean yes);

    static native byte[] words(long at, float[] sound, String style, int threads);

    private static boolean engine() {
        try {
            System.loadLibrary("talk");
            return true;
        } catch (UnsatisfiedLinkError e) {
            return false; // An old 32-bit phone.
        }
    }

    Talk(Context ctx, Ear ear) {
        this.ctx = ctx;
        this.ear = ear;
    }

    // ---------- The model ----------

    /** Outside the journal, so it is never in a backup. VoiceFile brings it in. */
    static File model(Context ctx) {
        return new File(ctx.getNoBackupFilesDir(), "malay-q5.bin");
    }

    static boolean possible(Context ctx) {
        return ENGINE && model(ctx).exists();
    }

    // ---------- Listening ----------

    /** The caller has checked that the microphone is allowed. */
    @SuppressWarnings("MissingPermission")
    void start() throws IOException {
        int min = AudioRecord.getMinBufferSize(Cutter.RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioRecord mic = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, Cutter.RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, Cutter.RATE * 4));
        if (mic.getState() != AudioRecord.STATE_INITIALIZED) {
            mic.release();
            throw new IOException("mic");
        }
        mic.startRecording();
        if (mic.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) {
            mic.release();
            throw new IOException("mic");
        }
        stopNow(false);
        new Thread(() -> listen(mic), "talk-listen").start();
        new Thread(this::write, "talk-write").start();
    }

    private void listen(AudioRecord mic) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO);
        Cutter cut = new Cutter();
        short[] step = new short[Cutter.STEP];
        int have = 0;
        try {
            while (listening) {
                int n = mic.read(step, have, step.length - have);
                if (n < 0) break;
                have += n;
                if (have < step.length) continue;
                have = 0;
                level = Math.min(1, Cutter.loudness(step) * 5);
                float[] piece = cut.add(step);
                if (piece != null) pieces.add(piece);
            }
        } finally {
            mic.release();
            listening = false;
            level = 0;
            float[] last = cut.rest();
            if (last != null) pieces.add(last);
            pieces.add(END);
        }
    }

    float level() {
        return level;
    }

    /** Stops listening. What was said is still written, unless it is dropped. */
    void stop(boolean keep) {
        listening = false;
        if (keep) return;
        dropped = true;
        stopNow(true);
    }

    // ---------- Writing ----------

    private void write() {
        long at = 0;
        String error = null;
        try {
            at = open(ctx.getApplicationInfo().nativeLibraryDir, model(ctx).getPath());
            if (at == 0) {
                // A broken copy would fail each time. A phone that is only short of memory keeps its copy.
                if (!VoiceFile.sha256(model(ctx)).equals(SUM)) model(ctx).delete();
                throw new IOException("model");
            }
            int threads = Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors() - 2));
            for (float[] p; (p = pieces.take()) != END && !dropped; ) {
                byte[] b = words(at, p, STYLE, threads);
                if (dropped) break;
                if (b == null) throw new IOException("words");
                String text = clean(new String(b, StandardCharsets.UTF_8));
                if (!text.isEmpty()) ear.heard(text);
            }
        } catch (IOException | InterruptedException | RuntimeException e) {
            error = Words.t("Tak dapat tukar suara jadi tulisan. Semak ruang telefon, lepas tu cuba lagi.", "Couldn't turn your voice into text. Check your phone's free space, then try again.");
        }
        listening = false;
        if (at != 0) shut(at);
        ear.end(dropped ? null : error);
    }

    /** Takes out what the model makes up when it hears nothing: marks for sounds, and its own example. */
    static String clean(String s) {
        String t = s.replaceAll("\\[[^\\]]*\\]|\\([^)]*\\)|[♪♫\uFFFD]", " ").replaceAll("\\s+", " ").trim();
        String bare = bare(t);
        // Short bits of the example are things people really say.
        if (bare.isEmpty() || (bare.length() > 30 && bare(STYLE).contains(bare))) return "";
        return t;
    }

    private static String bare(String s) {
        return s.toLowerCase(java.util.Locale.ROOT).replaceAll("[^\\p{L}\\p{N} ]", "").replaceAll("\\s+", " ").trim();
    }
}
