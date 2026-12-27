package com.hamzahkojai.timelessjourney;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.hardware.biometrics.BiometricPrompt;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.MediaRecorder;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.MimeTypeMap;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.ZipException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Everything the journal needs from the phone: storage, camera, gallery, sound, place and backup. */
@CapacitorPlugin(
    name = "Journal",
    permissions = {
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }),
        @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION }),
        @Permission(alias = "notify", strings = { "android.permission.POST_NOTIFICATIONS" }),
        // Android 13 and later
        @Permission(
            alias = "gallery",
            strings = {
                "android.permission.READ_MEDIA_IMAGES", "android.permission.READ_MEDIA_VIDEO", Manifest.permission.ACCESS_MEDIA_LOCATION
            }
        ),
        // Android 14 and later: adds "Select photos" to the system dialog
        @Permission(
            alias = "galleryPartial",
            strings = {
                "android.permission.READ_MEDIA_IMAGES",
                "android.permission.READ_MEDIA_VIDEO",
                "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
                Manifest.permission.ACCESS_MEDIA_LOCATION
            }
        ),
        @Permission(alias = "music", strings = { "android.permission.READ_MEDIA_AUDIO" }),
        @Permission(alias = "musicOld", strings = { Manifest.permission.READ_EXTERNAL_STORAGE }),
        @Permission(alias = "galleryOld", strings = { Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.ACCESS_MEDIA_LOCATION })
    }
)
public class JournalPlugin extends Plugin {

    private interface Job {
        void run() throws Exception;
    }

    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final ExecutorService heavy = Executors.newSingleThreadExecutor();
    private final ExecutorService previews = Executors.newFixedThreadPool(3);
    private File root;
    private File data;
    private File staging;
    private MediaFiles files;
    private MediaRecorder recorder;
    private volatile Talk talk;
    private File recording;
    private long lastProgress = 0;
    private PhoneLibrary library;
    private OldPhotos old;

    @Override
    public void load() {
        root = new File(getContext().getFilesDir(), "journal");
        data = new File(root, "data");
        staging = new File(root, "staging");
        new File(data, "entries").mkdirs();
        new File(data, "books").mkdirs();
        new File(data, "folders").mkdirs();
        new File(data, "items").mkdirs();
        new File(data, "letters").mkdirs();
        files = new MediaFiles(getContext(), root);
        library = new PhoneLibrary(getContext().getContentResolver());
        old = new OldPhotos(getContext(), root);
    }

    private void on(ExecutorService pool, PluginCall call, Job job) {
        pool.execute(() -> {
            try {
                job.run();
            } catch (Exception | OutOfMemoryError e) {
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
            }
        });
    }

    private void progress(String task, long done, long total) {
        long now = System.currentTimeMillis();
        if (now - lastProgress < 120 && done != total) return;
        lastProgress = now;
        JSObject o = new JSObject();
        o.put("task", task);
        o.put("done", done);
        o.put("total", total);
        notifyListeners("progress", o);
    }

    // ---------- Documents ----------

    private static String read(File f) throws IOException {
        return new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8);
    }

    /** Writes beside the old file and swaps, so a crash never leaves half a page. */
    private static void write(File f, String text) throws IOException {
        File tmp = new File(f.getParentFile(), f.getName() + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
            out.getFD().sync();
        }
        if (!tmp.renameTo(f)) throw new IOException(Words.t("Tak dapat simpan", "Couldn't save"));
    }

    private File doc(PluginCall call) {
        String id = call.getString("id", "");
        switch (call.getString("type", "")) {
            case "entry":
                return MediaFiles.safe(new File(data, "entries"), id + ".json");
            case "book":
                return MediaFiles.safe(new File(data, "books"), id + ".json");
            case "folder":
                return MediaFiles.safe(new File(data, "folders"), id + ".json");
            case "item":
                return MediaFiles.safe(new File(data, "items"), id + ".json");
            case "letter":
                return MediaFiles.safe(new File(data, "letters"), id + ".json");
            case "settings":
                return new File(data, "settings.json");
            case "draft":
                return new File(root, "draft.json");
            default:
                throw new IllegalArgumentException(Words.t("Jenis dokumen tak dikenali", "Unknown document type"));
        }
    }

    private static JSArray readAll(File dir) throws IOException {
        JSArray out = new JSArray();
        File[] all = dir.listFiles((d, n) -> n.endsWith(".json"));
        if (all != null) for (File f : all) out.put(read(f));
        return out;
    }

    @PluginMethod
    public void loadAll(PluginCall call) {
        on(io, call, () -> {
            JSObject r = new JSObject();
            r.put("base", root.getAbsolutePath());
            r.put("entries", readAll(new File(data, "entries")));
            r.put("books", readAll(new File(data, "books")));
            r.put("folders", readAll(new File(data, "folders")));
            r.put("items", readAll(new File(data, "items")));
            r.put("letters", readAll(new File(data, "letters")));
            File s = new File(data, "settings.json");
            File d = new File(root, "draft.json");
            if (s.exists()) r.put("settings", read(s));
            if (d.exists()) r.put("draft", read(d));
            call.resolve(r);
        });
    }

    @PluginMethod
    public void saveDoc(PluginCall call) {
        on(io, call, () -> {
            write(doc(call), call.getString("json", ""));
            call.resolve();
        });
    }

    @PluginMethod
    public void deleteDoc(PluginCall call) {
        on(io, call, () -> {
            doc(call).delete();
            call.resolve();
        });
    }

    @PluginMethod
    public void deleteMedia(PluginCall call) {
        on(io, call, () -> {
            for (Object f : call.getArray("files").toList()) files.delete((String) f);
            call.resolve();
        });
    }

    @PluginMethod
    public void storage(PluginCall call) {
        on(heavy, call, () -> {
            JSObject r = new JSObject();
            r.put("used", sizeOf(root));
            r.put("free", root.getUsableSpace());
            call.resolve(r);
        });
    }

    private static long sizeOf(File f) {
        File[] kids = f.listFiles();
        if (kids == null) return f.length();
        long n = 0;
        for (File k : kids) n += sizeOf(k);
        return n;
    }

    // ---------- Gallery ----------

    private boolean has(String permission) {
        return getContext().checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private String galleryAccess() {
        if (Build.VERSION.SDK_INT >= 33) {
            if (has("android.permission.READ_MEDIA_IMAGES") && has("android.permission.READ_MEDIA_VIDEO")) return "all";
            if (Build.VERSION.SDK_INT >= 34 && has("android.permission.READ_MEDIA_VISUAL_USER_SELECTED")) return "some";
            return "none";
        }
        return has(Manifest.permission.READ_EXTERNAL_STORAGE) ? "all" : "none";
    }

    @PluginMethod
    public void openGallery(PluginCall call) {
        String access = galleryAccess();
        boolean more = call.getBoolean("more", false);
        if (access.equals("none") || (more && access.equals("some"))) {
            String alias = Build.VERSION.SDK_INT >= 34 ? "galleryPartial" : Build.VERSION.SDK_INT >= 33 ? "gallery" : "galleryOld";
            requestPermissionForAlias(alias, call, "galleryAnswered");
        } else {
            listGallery(call);
        }
    }

    @PermissionCallback
    private void galleryAnswered(PluginCall call) {
        listGallery(call);
    }

    private void listGallery(PluginCall call) {
        on(heavy, call, () -> {
            JSObject r = new JSObject();
            String access = galleryAccess();
            r.put("access", access);
            boolean open = !access.equals("none");
            if (open) library.refresh();
            r.put("total", open ? library.total() : 0);
            r.put("albums", open ? library.albums() : new JSArray());
            call.resolve(r);
        });
    }

    @PluginMethod
    public void galleryPage(PluginCall call) {
        on(heavy, call, () -> {
            JSObject r = new JSObject();
            r.put("items", library.page(call.getString("album", "all"), call.getInt("from", 0), call.getInt("count", 120)));
            call.resolve(r);
        });
    }

    @PluginMethod
    public void galleryThumb(PluginCall call) {
        on(previews, call, () -> {
            Uri uri = Uri.parse(call.getString("uri"));
            File f = files.galleryThumb(uri, new File(getContext().getCacheDir(), "gallery"));
            JSObject r = new JSObject();
            r.put("path", f.getAbsolutePath());
            call.resolve(r);
        });
    }

    @PluginMethod
    public void importMedia(PluginCall call) {
        String id = call.getString("id");
        on(heavy, call, () -> {
            MediaFiles.safe(files.media, id);
            call.resolve(files.importUri(Uri.parse(call.getString("uri")), id, (d, t) -> progress("import", d, t)));
        });
    }

    @PluginMethod
    public void pickFiles(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        String type = call.getString("type", "media");
        String[] mimes = type.equals("audio")
            ? new String[] { "audio/*", "application/ogg" }
            : type.equals("image") ? new String[] { "image/*" } : new String[] { "image/*", "video/*", "audio/*" };
        i.putExtra(Intent.EXTRA_MIME_TYPES, mimes);
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, call.getBoolean("multiple", false));
        startActivityForResult(call, i, "filesPicked");
    }

    @ActivityCallback
    private void filesPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject r = new JSObject();
        r.put("uris", result.getResultCode() == Activity.RESULT_OK ? urisOf(result.getData()) : new JSArray());
        call.resolve(r);
    }

    private static JSArray urisOf(Intent i) {
        JSArray out = new JSArray();
        if (i == null) return out;
        ClipData clip = i.getClipData();
        if (clip != null) {
            for (int k = 0; k < clip.getItemCount(); k++) {
                if (clip.getItemAt(k).getUri() != null) out.put(clip.getItemAt(k).getUri().toString());
            }
        } else if (i.getData() != null) {
            out.put(i.getData().toString());
        }
        return out;
    }

    // ---------- Photos of this day in other years ----------

    @PluginMethod
    public void oldPhotos(PluginCall call) {
        on(heavy, call, () -> {
            JSObject r = new JSObject();
            String access = galleryAccess();
            r.put("access", access);
            r.put("phone", access.equals("none") ? new JSArray() : old.onPhone(LocalDate.now(), call.getInt("near", 3)));
            r.put("google", old.kept());
            r.put("size", old.size());
            call.resolve(r);
        });
    }

    @PluginMethod
    public void oldPicture(PluginCall call) {
        on(previews, call, () -> {
            File f = old.picture(files, Uri.parse(call.getString("uri")), call.getInt("max", 1440));
            call.resolve(new JSObject().put("path", f.getAbsolutePath()));
        });
    }

    @PluginMethod
    public void pickOldPhotos(PluginCall call) {
        try {
            startActivityForResult(call, OldPhotos.picker(), "oldPicked");
        } catch (ActivityNotFoundException e) {
            call.reject(Words.t("Phone ni tak ada pemilih gambar.", "This phone has no photo picker."));
        }
    }

    @ActivityCallback
    private void oldPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        on(heavy, call, () -> {
            JSArray uris = result.getResultCode() == Activity.RESULT_OK ? urisOf(result.getData()) : new JSArray();
            int total = uris.length();
            AtomicInteger done = new AtomicInteger(), added = new AtomicInteger(), same = new AtomicInteger(), undated = new AtomicInteger();
            // Most of the time goes to waiting for the internet, so a few come at once.
            ExecutorService some = Executors.newFixedThreadPool(4);
            for (int i = 0; i < total; i++) {
                Uri uri = Uri.parse(uris.getString(i));
                some.execute(() -> {
                    try {
                        OldPhotos.Added a = old.add(uri);
                        (a == OldPhotos.Added.NEW ? added : a == OldPhotos.Added.SAME ? same : undated).incrementAndGet();
                    } catch (IOException | RuntimeException | OutOfMemoryError ignored) {
                        // Counted below as one that could not be read.
                    }
                    progress("import", done.incrementAndGet(), total);
                });
            }
            some.shutdown();
            some.awaitTermination(1, TimeUnit.HOURS);
            call.resolve(new JSObject().put("picked", total).put("added", added.get()).put("same", same.get()).put("undated", undated.get()));
        });
    }

    @PluginMethod
    public void dropOldPhotos(PluginCall call) {
        on(heavy, call, () -> {
            Set<String> gone = new HashSet<>();
            for (Object id : call.getArray("ids").toList()) gone.add((String) id);
            old.drop(gone);
            call.resolve();
        });
    }

    /** Puts the whole photo from Google Photos in the phone's gallery, or only the small copy when that is asked for. */
    @PluginMethod
    public void saveOldPhoto(PluginCall call) {
        on(heavy, call, () -> {
            String small = call.getString("file");
            if (small != null) {
                toGallery(MediaFiles.safe(new File(root, "throwback"), small));
                call.resolve();
                return;
            }
            Uri uri = Uri.parse(call.getString("uri"));
            String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(getContext().getContentResolver().getType(uri));
            File f = new File(getContext().getCacheDir(), "google-photos-" + System.currentTimeMillis() + "." + (ext == null ? "jpg" : ext));
            try {
                try (InputStream in = getContext().getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(f)) {
                    if (in == null) throw new IOException(Words.t("Gambar tak dapat dibuka.", "The photo can't be opened."));
                    copy(in, out);
                }
                toGallery(f);
            } finally {
                f.delete();
            }
            call.resolve();
        });
    }

    // ---------- Camera ----------

    private SharedPreferences pending() {
        return getContext().getSharedPreferences("capture", Context.MODE_PRIVATE);
    }

    private Uri shared(File f) {
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
    }

    /** Opens the phone's own camera. Video gets full quality and no time limit. */
    @PluginMethod
    public void capture(PluginCall call) {
        // An app with its own camera screen needs this even to open the phone's camera app.
        if (getPermissionState("camera") != PermissionState.GRANTED) requestPermissionForAlias("camera", call, "cameraAnswered");
        else openCamera(call);
    }

    @PermissionCallback
    private void cameraAnswered(PluginCall call) {
        if (getPermissionState("camera") == PermissionState.GRANTED) openCamera(call);
        else call.reject(Words.t("Kamera tak dibenarkan. Buka Tetapan telefon untuk benarkan.", "The camera isn't allowed. Open your phone's Settings to allow it."));
    }

    /** What the camera screen of the home screen widget left for the journal. It stays there until clearSnap. */
    @PluginMethod
    public void takeSnap(PluginCall call) {
        on(heavy, call, () -> {
            SharedPreferences p = CaptureActivity.prefs(getContext());
            JSArray media = new JSArray();
            for (String name : CaptureActivity.waiting(getContext())) {
                File f = MediaFiles.safe(files.media, name);
                if (f.length() > 0) media.put(describeCapture(f));
            }
            JSObject r = new JSObject();
            r.put("media", media);
            r.put("text", p.getString("text", ""));
            r.put("gallery", p.getBoolean("gallery", false));
            call.resolve(r);
        });
    }

    @PluginMethod
    public void clearSnap(PluginCall call) {
        CaptureActivity.prefs(getContext()).edit().clear().commit();
        call.resolve();
    }

    private void openCamera(PluginCall call) {
        boolean video = "video".equals(call.getString("kind"));
        File f = MediaFiles.safe(files.media, call.getString("id") + (video ? ".mp4" : ".jpg"));
        Intent i = new Intent(video ? MediaStore.ACTION_VIDEO_CAPTURE : MediaStore.ACTION_IMAGE_CAPTURE);
        i.putExtra(MediaStore.EXTRA_OUTPUT, shared(f));
        i.setClipData(ClipData.newRawUri("", shared(f)));
        i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (video) i.putExtra(MediaStore.EXTRA_VIDEO_QUALITY, 1);
        // Android may close the app while the camera is open. This is how the file is found again.
        pending().edit().putString("file", f.getName()).commit();
        try {
            startActivityForResult(call, i, "captured");
        } catch (ActivityNotFoundException e) {
            pending().edit().clear().apply();
            call.reject(Words.t("Tak jumpa app kamera dalam telefon ni.", "No camera app found on this phone."));
        }
    }

    @ActivityCallback
    private void captured(PluginCall call, ActivityResult result) {
        if (call == null) return;
        on(heavy, call, () -> {
            String name = pending().getString("file", null);
            pending().edit().clear().commit();
            JSObject r = new JSObject();
            File f = name == null ? null : MediaFiles.safe(files.media, name);
            if (result.getResultCode() != Activity.RESULT_OK || f == null) {
                if (f != null) f.delete();
                call.resolve(r);
                return;
            }
            Uri other = result.getData() == null ? null : result.getData().getData();
            if (f.length() > 0) {
                r.put("media", describeCapture(f));
            } else if (other != null) {
                // Some cameras ignore the requested file and answer with their own.
                f.delete();
                r.put("media", files.importUri(other, call.getString("id"), (d, t) -> progress("import", d, t)));
            } else {
                f.delete();
                throw new IOException(Words.t("Kamera tak simpan apa-apa. Cuba lagi.", "The camera didn't save anything. Try again."));
            }
            call.resolve(r);
        });
    }

    private JSObject describeCapture(File f) {
        String n = f.getName();
        JSObject m = files.describe(f, n.endsWith(".mp4") ? "video" : n.endsWith(".m4a") ? "audio" : "image", n);
        m.put("captured", f.lastModified());
        return m;
    }

    /** Returns a photo or video that was taken just before Android closed the app. */
    @PluginMethod
    public void recoverCapture(PluginCall call) {
        on(heavy, call, () -> {
            String name = pending().getString("file", null);
            pending().edit().clear().commit();
            JSObject r = new JSObject();
            if (name != null) {
                File f = MediaFiles.safe(files.media, name);
                if (f.length() > 0) r.put("media", describeCapture(f));
                else f.delete();
            }
            call.resolve(r);
        });
    }

    // ---------- Voice ----------

    private void keepAwake(boolean on) {
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    @PluginMethod
    public void startVoice(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) requestPermissionForAlias("mic", call, "micAnswered");
        else record(call);
    }

    @PermissionCallback
    private void micAnswered(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) {
            if ("startTalk".equals(call.getMethodName())) listen(call);
            else record(call);
        } else call.reject(Words.t("Mikrofon tak dibenarkan. Buka Tetapan telefon untuk benarkan.", "The microphone isn't allowed. Open your phone's Settings to allow it."));
    }

    private synchronized void record(PluginCall call) {
        endVoice(false);
        recording = MediaFiles.safe(files.media, call.getString("id") + ".m4a");
        recorder = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(getContext()) : new MediaRecorder();
        try {
            recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            recorder.setAudioSamplingRate(44100);
            recorder.setAudioEncodingBitRate(128000);
            recorder.setOutputFile(recording);
            recorder.prepare();
            recorder.start();
            keepAwake(true);
            call.resolve();
        } catch (IOException | RuntimeException e) {
            endVoice(false);
            call.reject(Words.t("Tak dapat mula rakam suara.", "Couldn't start recording."));
        }
    }

    @PluginMethod
    public synchronized void voiceLevel(PluginCall call) {
        JSObject r = new JSObject();
        r.put("level", talk != null ? talk.level() : recorder == null ? 0 : recorder.getMaxAmplitude() / 32767.0);
        call.resolve(r);
    }

    @PluginMethod
    public void stopVoice(PluginCall call) {
        boolean keep = call.getBoolean("keep", true);
        on(heavy, call, () -> {
            File f = endVoice(keep);
            JSObject r = new JSObject();
            if (f != null) {
                JSObject m = files.describe(f, "audio", f.getName());
                m.put("captured", f.lastModified());
                r.put("media", m);
            }
            call.resolve(r);
        });
    }

    private synchronized File endVoice(boolean keep) {
        if (recorder == null) return null;
        boolean ok = keep;
        try {
            recorder.stop();
        } catch (RuntimeException e) {
            ok = false; // Stopped before any sound was written.
        }
        recorder.release();
        recorder = null;
        keepAwake(false);
        File f = recording;
        recording = null;
        if (ok && f.length() > 0) return f;
        f.delete();
        return null;
    }

    // ---------- Speech to text ----------

    @PluginMethod
    public void canTalk(PluginCall call) {
        JSObject r = new JSObject();
        r.put("can", Talk.possible(getContext()));
        r.put("engine", Talk.ENGINE);
        call.resolve(r);
    }

    /** The makers' own copy, at the version that was tried out. Nothing of the journal is sent: it is only a download. */
    private static final String VOICE = "https://huggingface.co/mesolitica/malaysian-whisper-small-v3/resolve/ea0c0732303a436a8795dd00b4d844e4cb191b63/model.safetensors";
    // Shared, because Android can make this page anew while the old one is still finishing.
    private static volatile boolean fetching = false, enough = false;

    private File voicePart() {
        return new File(getContext().getNoBackupFilesDir(), "malay-q5.part");
    }

    private NetworkCapabilities line() {
        ConnectivityManager c = getContext().getSystemService(ConnectivityManager.class);
        return c.getNetworkCapabilities(c.getActiveNetwork());
    }

    private static boolean free(NetworkCapabilities n) {
        return n != null && n.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED);
    }

    /** Whether the speech model is here, how much of it is, and what sort of internet there is. */
    @PluginMethod
    public void voiceFile(PluginCall call) {
        NetworkCapabilities n = line();
        call.resolve(new JSObject().put("ready", Talk.possible(getContext())).put("getting", fetching).put("done", VoiceFile.done(voicePart())).put("online", n != null).put("free", free(n)));
    }

    /** Brings the speech model in, and answers when it is whole. Progress comes as events. */
    @PluginMethod
    public synchronized void getVoiceFile(PluginCall call) {
        if (fetching) {
            call.reject(Words.t("Fail suara tengah didownload.", "The voice file is already downloading."));
            return;
        }
        fetching = true;
        enough = false;
        boolean paid = call.getBoolean("paid", false);
        keepAwake(true);
        new Thread(() -> {
            String error = null;
            try {
                fetchVoice(paid);
            } catch (VoiceFile.Broken e) {
                error = Words.t("Fail suara yang sampai tak betul. Cuba download sekali lagi.", "The voice file didn't arrive correctly. Try downloading it again.");
            } catch (IOException | RuntimeException e) {
                error = enough ? "stopped" : e instanceof Said ? e.getMessage() : Words.t("Internet terputus. Tekan Sambung untuk teruskan.", "The internet dropped. Tap Resume to continue.");
            }
            fetching = false;
            keepAwake(false);
            if (error == null) call.resolve();
            else call.reject(error);
        }, "voice-file").start();
    }

    @PluginMethod
    public void stopVoiceFile(PluginCall call) {
        enough = true;
        call.resolve();
    }

    /** Something to tell the writer as it is. */
    private static class Said extends IOException {

        Said(String text) {
            super(text);
        }
    }

    private void fetchVoice(boolean paid) throws IOException {
        File part = voicePart();
        VoiceFile v;
        try (InputStream plan = getContext().getAssets().open("talk/plan.bin")) {
            v = new VoiceFile(plan);
        }
        if (part.length() + part.getParentFile().getUsableSpace() < 260L << 20) throw new Said(Words.t("Ruang telefon tak cukup. Kosongkan lebih kurang 300 MB dulu.", "Not enough space on your phone. Free up about 300 MB first."));
        VoiceFile.Watcher watcher = new VoiceFile.Watcher() {
            private long next = 0;

            @Override
            public void at(long done, long total) {
                JournalPlugin.this.progress("voice", done, total);
            }

            @Override
            public void check() throws IOException {
                if (enough) throw new IOException("stopped");
                long now = System.currentTimeMillis();
                if (now < next) return;
                next = now + 2000;
                NetworkCapabilities n = line();
                // Out of the house, the phone changes to mobile data by itself.
                if (!paid && n != null && !free(n)) throw new Said(Words.t("Wi-Fi terputus, jadi download berhenti. Sambung bila ada Wi-Fi.", "Wi-Fi dropped, so the download stopped. Resume when you're back on Wi-Fi."));
            }
        };
        for (int failed = 0; ; ) {
            long before = VoiceFile.done(part);
            try {
                watcher.check();
                v.fetch(at -> openVoice(at, v.total), part, watcher);
                break;
            } catch (Said e) {
                throw e;
            } catch (IOException e) {
                failed = VoiceFile.done(part) > before ? 1 : failed + 1;
                if (enough || failed > 5) throw e;
                android.os.SystemClock.sleep(1500L * failed);
            }
        }
        VoiceFile.finish(part, Talk.model(getContext()), Talk.SUM);
    }

    private static InputStream openVoice(long at, long total) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(VOICE).openConnection();
        c.setConnectTimeout(20_000);
        c.setReadTimeout(20_000);
        c.setRequestProperty("Range", "bytes=" + at + "-");
        c.setRequestProperty("Accept-Encoding", "identity");
        // By itself Android would say which phone this is.
        c.setRequestProperty("User-Agent", "Mozilla/5.0");
        if (c.getResponseCode() != 206 || !("bytes " + at + "-" + (total - 1) + "/" + total).equals(c.getHeaderField("Content-Range"))) {
            c.disconnect();
            throw new IOException("answer " + c.getResponseCode());
        }
        return c.getInputStream();
    }

    /** Words come as "heard" events, and one "talked" event ends it. */
    @PluginMethod
    public void startTalk(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) requestPermissionForAlias("mic", call, "micAnswered");
        else listen(call);
    }

    private synchronized void listen(PluginCall call) {
        if (talk != null) {
            call.reject(Words.t("Tunggu tulisan tadi siap dulu.", "Wait for the last text to finish first."));
            return;
        }
        endVoice(false);
        Talk t = new Talk(
            getContext(),
            new Talk.Ear() {
                @Override
                public void heard(String text) {
                    notifyListeners("heard", new JSObject().put("text", text));
                }

                @Override
                public void end(String error) {
                    synchronized (JournalPlugin.this) {
                        talk = null;
                    }
                    keepAwake(false);
                    notifyListeners("talked", new JSObject().put("error", error));
                }
            }
        );
        try {
            t.start();
        } catch (IOException | RuntimeException e) {
            call.reject(Words.t("Tak dapat guna mikrofon. Mungkin app lain tengah guna.", "Couldn't use the microphone. Another app may be using it."));
            return;
        }
        talk = t;
        keepAwake(true);
        call.resolve();
    }

    @PluginMethod
    public synchronized void stopTalk(PluginCall call) {
        if (talk != null) talk.stop(call.getBoolean("keep", true));
        call.resolve();
    }

    /** Android silences the microphone behind other apps, so listening ends there. The writing goes on. */
    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        Talk t = talk;
        if (t != null) t.stop(true);
    }

    // ---------- Place ----------

    @PluginMethod
    public void locate(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED && !has(Manifest.permission.ACCESS_COARSE_LOCATION)) {
            if (call.getBoolean("quiet", false)) call.resolve(new JSObject());
            else requestPermissionForAlias("location", call, "locationAnswered");
        } else {
            findPlace(call);
        }
    }

    @PermissionCallback
    private void locationAnswered(PluginCall call) {
        if (has(Manifest.permission.ACCESS_COARSE_LOCATION)) findPlace(call);
        else call.reject(Words.t("Lokasi tak dibenarkan. Buka Tetapan telefon untuk benarkan.", "Location isn't allowed. Open your phone's Settings to allow it."));
    }

    @SuppressWarnings({ "MissingPermission", "deprecation" })
    private void findPlace(PluginCall call) {
        LocationManager lm = getContext().getSystemService(LocationManager.class);
        Location best = null;
        String provider = null;
        for (String p : new String[] { "fused", LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER }) {
            try {
                if (!lm.isProviderEnabled(p)) continue;
                if (provider == null) provider = p;
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            } catch (SecurityException | IllegalArgumentException ignored) {
                // Not on this phone, or only a rough location is allowed.
            }
        }
        if (best != null && System.currentTimeMillis() - best.getTime() < 120_000) {
            found(call, best);
            return;
        }
        if (provider == null) {
            if (best != null) found(call, best);
            else call.reject(Words.t("Hidupkan lokasi telefon dulu.", "Turn on your phone's location first."));
            return;
        }
        Location fallback = best;
        boolean[] done = { false };
        Handler main = new Handler(Looper.getMainLooper());
        LocationListener listener = new LocationListener() {
            @Override
            public void onLocationChanged(Location l) {
                if (done[0]) return;
                done[0] = true;
                found(call, l);
            }

            @Override
            public void onProviderDisabled(String p) {}

            @Override
            public void onProviderEnabled(String p) {}
        };
        try {
            lm.requestSingleUpdate(provider, listener, Looper.getMainLooper());
        } catch (SecurityException e) {
            call.reject(Words.t("Lokasi tak dibenarkan.", "Location isn't allowed."));
            return;
        }
        main.postDelayed(
            () -> {
                if (done[0]) return;
                done[0] = true;
                lm.removeUpdates(listener);
                if (fallback != null) found(call, fallback);
                else call.reject(Words.t("Tak dapat cari lokasi. Cuba dekat kawasan terbuka.", "Couldn't find your location. Try again out in the open."));
            },
            12_000
        );
    }

    private void found(PluginCall call, Location l) {
        on(previews, call, () -> call.resolve(place(l.getLatitude(), l.getLongitude())));
    }

    @PluginMethod
    public void placeName(PluginCall call) {
        on(previews, call, () -> call.resolve(place(call.getDouble("lat"), call.getDouble("lon"))));
    }

    @SuppressWarnings("deprecation")
    private JSObject place(double lat, double lon) {
        JSObject r = new JSObject();
        r.put("lat", lat);
        r.put("lon", lon);
        try {
            List<Address> all = new Geocoder(getContext(), new Locale("ms", "MY")).getFromLocation(lat, lon, 1);
            if (all != null && !all.isEmpty()) {
                Address a = all.get(0);
                List<String> parts = new ArrayList<>();
                for (String s : new String[] { a.getSubLocality(), a.getLocality(), a.getAdminArea() }) {
                    if (s != null && !parts.contains(s)) parts.add(s);
                }
                if (parts.isEmpty() && a.getMaxAddressLineIndex() >= 0) parts.add(a.getAddressLine(0));
                r.put("name", String.join(", ", parts));
                if (a.getMaxAddressLineIndex() >= 0) r.put("address", a.getAddressLine(0));
            }
        } catch (IOException | RuntimeException ignored) {
            // Offline: the coordinates are still kept.
        }
        return r;
    }

    /** Looks a place up by its name, near `lat` and `lon` first and then anywhere. */
    @SuppressWarnings("deprecation")
    @PluginMethod
    public void searchPlaces(PluginCall call) {
        on(previews, call, () -> {
            String term = call.getString("term", "").trim();
            Double lat = call.getDouble("lat");
            Double lon = call.getDouble("lon");
            Geocoder g = new Geocoder(getContext(), new Locale("ms", "MY"));
            List<Address> all = new ArrayList<>();
            if (!term.isEmpty() && Geocoder.isPresent()) {
                if (lat != null && lon != null) {
                    List<Address> close = g.getFromLocationName(term, 5, Math.max(-90, lat - 0.5), Math.max(-180, lon - 0.5), Math.min(90, lat + 0.5), Math.min(180, lon + 0.5));
                    if (close != null) all.addAll(close);
                }
                List<Address> any = g.getFromLocationName(term, 5);
                if (any != null) all.addAll(any);
            }
            JSArray places = new JSArray();
            for (Address a : all) {
                if (!a.hasLatitude() || !a.hasLongitude()) continue;
                JSObject p = new JSObject();
                p.put("lat", a.getLatitude());
                p.put("lon", a.getLongitude());
                p.put("name", a.getFeatureName());
                if (a.getMaxAddressLineIndex() >= 0) p.put("address", a.getAddressLine(0));
                places.put(p);
            }
            JSObject r = new JSObject();
            r.put("places", places);
            call.resolve(r);
        });
    }

    // ---------- Songs ----------

    private boolean musicAllowed() {
        return has(Build.VERSION.SDK_INT >= 33 ? "android.permission.READ_MEDIA_AUDIO" : Manifest.permission.READ_EXTERNAL_STORAGE);
    }

    /** The songs kept on the phone. Asks for permission only when `ask` is set. */
    @PluginMethod
    public void phoneSongs(PluginCall call) {
        if (musicAllowed() || !call.getBoolean("ask", false)) listSongs(call);
        else requestPermissionForAlias(Build.VERSION.SDK_INT >= 33 ? "music" : "musicOld", call, "musicAnswered");
    }

    @PermissionCallback
    private void musicAnswered(PluginCall call) {
        listSongs(call);
    }

    private void listSongs(PluginCall call) {
        on(heavy, call, () -> {
            JSObject r = new JSObject();
            r.put("allowed", musicAllowed());
            r.put("songs", musicAllowed() ? library.songs() : new JSArray());
            call.resolve(r);
        });
    }

    @PluginMethod
    public void searchSongs(PluginCall call) {
        on(previews, call, () -> {
            String q = Uri.encode(call.getString("term", ""));
            URL url = new URL("https://itunes.apple.com/search?media=music&entity=song&limit=25&country=MY&term=" + q);
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            c.setConnectTimeout(12_000);
            c.setReadTimeout(12_000);
            try {
                if (c.getResponseCode() != 200) throw new IOException(Words.t("Carian lagu tak dapat dibuat sekarang.", "Song search isn't available right now."));
                try (InputStream in = c.getInputStream()) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    copy(in, out);
                    JSObject r = new JSObject();
                    r.put("json", out.toString("UTF-8"));
                    call.resolve(r);
                }
            } finally {
                c.disconnect();
            }
        });
    }

    /** The start of a web page, where its title and picture are named. */
    @PluginMethod
    public void readPage(PluginCall call) {
        on(previews, call, () -> {
            WebPage p = WebPage.open(call.getString("url", ""), agent(), null);
            try {
                JSObject r = new JSObject();
                r.put("url", p.url);
                r.put("text", p.text());
                call.resolve(r);
            } finally {
                p.close();
            }
        });
    }

    private PageLook looking;

    /** The same through a hidden browser, for pages that readPage can't make sense of. One at a time. */
    @PluginMethod
    public void lookPage(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                if (looking != null) looking.finish();
                looking = new PageLook(getActivity(), WebPage.secure(call.getString("url", "")), (r) -> {
                    looking = null;
                    if (r == null) call.reject(Words.t("Laman tak dapat dibuka.", "The page couldn't be opened."));
                    else call.resolve(r);
                });
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
            }
        });
    }

    private PagePick picking;

    /** Opens a link inside the app, where the writer takes the picture they see. Closing it gives nothing. */
    @PluginMethod
    public void pickPage(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                if (picking != null) picking.finish(null);
                picking = new PagePick(getActivity(), WebPage.secure(call.getString("url", "")), (r) -> {
                    picking = null;
                    call.resolve(r == null ? new JSObject() : r);
                });
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
            }
        });
    }

    /** Keeps the picture of a saved link, so it still shows without internet. */
    @PluginMethod
    public void keepImage(PluginCall call) {
        on(previews, call, () -> {
            WebPage p = WebPage.open(call.getString("url", ""), agent(), call.getString("from", ""));
            String id = call.getString("id", "");
            File tmp = MediaFiles.safe(files.media, id + ".tmp");
            try {
                File target;
                try {
                    p.saveTo(tmp);
                    String ext = WebPage.imageExt(tmp);
                    if (ext == null) throw new IOException(Words.t("Bukan gambar.", "That's not a picture."));
                    target = MediaFiles.safe(files.media, id + ext);
                    if (!tmp.renameTo(target)) throw new IOException(Words.t("Gambar tak dapat disimpan.", "The picture couldn't be saved."));
                } finally {
                    tmp.delete();
                }
                call.resolve(files.describe(target, "image", target.getName()));
            } finally {
                p.close();
            }
        });
    }

    private String agent() {
        return android.webkit.WebSettings.getDefaultUserAgent(getContext());
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[1 << 16];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
    }

    // ---------- Open, share, save ----------

    @PluginMethod
    public void playVideo(PluginCall call) {
        // One from the phone's gallery, looked at before it is chosen.
        String uri = call.getString("uri");
        if (uri != null) {
            if (!uri.startsWith("content://")) {
                call.reject(Words.t("Video ni tak boleh dibuka.", "This video can't be opened."));
                return;
            }
            getActivity().startActivity(new Intent(getContext(), PlayerActivity.class).putExtra("uri", uri));
            call.resolve();
            return;
        }
        File f = MediaFiles.safe(files.media, call.getString("file"));
        if (!f.exists()) {
            call.reject(Words.t("Fail video ni dah tak ada.", "This video file is gone."));
            return;
        }
        getActivity().startActivity(new Intent(getContext(), PlayerActivity.class).putExtra("path", f.getAbsolutePath()));
        call.resolve();
    }

    @PluginMethod
    public void openLink(PluginCall call) {
        Uri u = Uri.parse(call.getString("url", ""));
        String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("http") && !scheme.equals("https") && !scheme.equals("geo")) {
            call.reject(Words.t("Link ni tak boleh dibuka.", "This link can't be opened."));
            return;
        }
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW, u));
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject(Words.t("Tak ada app yang boleh buka link ni.", "No app can open this link."));
        }
    }

    @PluginMethod
    public void share(PluginCall call) throws JSONException {
        ArrayList<Uri> uris = new ArrayList<>();
        String mime = null;
        for (Object o : call.getArray("files", new JSArray()).toList()) {
            File f = MediaFiles.safe(files.media, (String) o);
            if (!f.exists()) continue;
            uris.add(shared(f));
            String m = MediaFiles.mimeOf(f);
            mime = mime == null || mime.equals(m) ? m : "*/*";
        }
        String text = call.getString("text", "");
        Intent i = new Intent(uris.size() > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND);
        i.setType(mime == null ? "text/plain" : mime);
        if (!text.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, text);
        if (uris.size() == 1) i.putExtra(Intent.EXTRA_STREAM, uris.get(0));
        if (uris.size() > 1) i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
        if (!uris.isEmpty()) {
            ClipData clip = ClipData.newRawUri("", uris.get(0));
            for (int k = 1; k < uris.size(); k++) clip.addItem(new ClipData.Item(uris.get(k)));
            i.setClipData(clip);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        }
        getActivity().startActivity(Intent.createChooser(i, Words.t("Kongsi", "Share")));
        call.resolve();
    }

    @PluginMethod
    public void saveToGallery(PluginCall call) {
        on(heavy, call, () -> {
            toGallery(MediaFiles.safe(files.media, call.getString("file")));
            call.resolve();
        });
    }

    private void toGallery(File f) throws IOException {
        String mime = MediaFiles.mimeOf(f);
        boolean video = mime.startsWith("video/");
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, f.getName());
        v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, (video ? "Movies" : "Pictures") + "/Timeless Journey");
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri table = video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        Uri u = getContext().getContentResolver().insert(table, v);
        if (u == null) throw new IOException(Words.t("Tak dapat simpan ke galeri.", "Couldn't save to the gallery."));
        try (InputStream in = new FileInputStream(f); OutputStream out = getContext().getContentResolver().openOutputStream(u)) {
            copy(in, out);
        } catch (IOException e) {
            getContext().getContentResolver().delete(u, null, null);
            throw e;
        }
        v.clear();
        v.put(MediaStore.MediaColumns.IS_PENDING, 0);
        getContext().getContentResolver().update(u, v, null, null);
    }

    /** Cards aren't part of the journal: they wait in the cache until the next one is made. */
    @PluginMethod
    public void sendCard(PluginCall call) {
        on(heavy, call, () -> {
            File dir = new File(getContext().getCacheDir(), "cards");
            dir.mkdirs();
            File[] old = dir.listFiles();
            // The last few stay, because another app may still be reading one.
            if (old != null) for (File f : old) if (f.lastModified() < System.currentTimeMillis() - 3600_000L) f.delete();
            File f = new File(dir, "timeless-journey-" + System.currentTimeMillis() + ".jpg");
            Files.write(f.toPath(), Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            if ("gallery".equals(call.getString("to"))) toGallery(f);
            else send(f, "image/jpeg");
            call.resolve();
        });
    }

    // ---------- Monthly film ----------

    private FilmMaker film;

    private File filmFolder() {
        return new File(getContext().getCacheDir(), "film");
    }

    /** Pictures the page has drawn for the film, one at a time. The first call of a film clears the last one's. */
    @PluginMethod
    public void filmPart(PluginCall call) {
        on(heavy, call, () -> {
            File dir = filmFolder();
            if (call.getBoolean("first", false)) BackupZip.deleteTree(dir);
            dir.mkdirs();
            Files.write(MediaFiles.safe(dir, call.getString("name")).toPath(), Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            call.resolve();
        });
    }

    @PluginMethod
    public void makeFilm(PluginCall call) throws JSONException {
        List<FilmMaker.Scene> scenes = new ArrayList<>();
        for (Object o : call.getArray("scenes", new JSArray()).toList()) {
            JSONObject s = (JSONObject) o;
            FilmMaker.Scene x = new FilmMaker.Scene();
            x.clip = s.has("clip");
            x.file = x.clip ? MediaFiles.safe(files.media, s.getString("clip")) : MediaFiles.safe(filmFolder(), s.getString("still"));
            if (s.has("over")) x.over = MediaFiles.safe(filmFolder(), s.getString("over"));
            x.ms = s.getLong("ms");
            if (x.file.exists()) scenes.add(x);
        }
        String song = call.getString("song");
        long from = Math.round(call.getDouble("songFrom", 0.0) * 1000);
        File out = new File(new File(getContext().getCacheDir(), "cards"), "timeless-journey-" + System.currentTimeMillis() + ".mp4");
        out.getParentFile().mkdirs();
        getActivity().runOnUiThread(() -> {
            if (film != null) film.cancel();
            film = new FilmMaker();
            keepAwake(true);
            FilmMaker.Watcher watcher = new FilmMaker.Watcher() {
                @Override
                public void progress(int percent) {
                    notifyListeners("progress", new JSObject().put("task", "film").put("done", percent).put("total", 100));
                }

                @Override
                public void end(File made) {
                    film = null;
                    keepAwake(false);
                    heavy.execute(() -> BackupZip.deleteTree(filmFolder()));
                    if (made == null) call.reject(Words.t("Video tak jadi disiapkan.", "The video wasn't finished."));
                    else call.resolve(new JSObject().put("path", made.getPath()));
                }
            };
            try {
                film.start(getContext(), scenes, song == null ? null : MediaFiles.safe(files.media, song), from, 1080, 1920, out, watcher);
            } catch (RuntimeException e) {
                film = null;
                keepAwake(false);
                call.reject(Words.t("Video tak dapat dibuat dengan telefon ni.", "This phone couldn't make the video."));
            }
        });
    }

    @PluginMethod
    public void cancelFilm(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (film != null) film.cancel();
            call.resolve();
        });
    }

    @PluginMethod
    public void sendFilm(PluginCall call) {
        on(heavy, call, () -> {
            File f = MediaFiles.safe(new File(getContext().getCacheDir(), "cards"), new File(call.getString("path")).getName());
            if ("gallery".equals(call.getString("to"))) toGallery(f);
            else send(f, "video/mp4");
            call.resolve();
        });
    }

    // ---------- PDF book ----------

    private File printed;

    /** Adds the next bytes of a book. The first call begins a new file. */
    @PluginMethod
    public void bookPart(PluginCall call) {
        on(heavy, call, () -> {
            if (call.getBoolean("first", false)) {
                File dir = new File(getContext().getCacheDir(), "books");
                BackupZip.deleteTree(dir);
                dir.mkdirs();
                String name = call.getString("name", "").replaceAll("[^\\p{L}\\p{N} ._-]", "").trim();
                printed = new File(dir, (name.isEmpty() ? "Timeless Journey" : name.length() > 60 ? name.substring(0, 60) : name) + ".pdf");
                keepAwake(true);
            }
            try (OutputStream out = new FileOutputStream(printed, true)) {
                out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            }
            call.resolve(new JSObject().put("path", printed.getPath()));
        });
    }

    @PluginMethod
    public void bookEnd(PluginCall call) {
        keepAwake(false);
        call.resolve();
    }

    /** Only the last book is kept, and it is found again even if the phone closed the app in between. */
    private File lastBook() {
        File[] all = new File(getContext().getCacheDir(), "books").listFiles();
        return all == null || all.length == 0 ? null : all[0];
    }

    @PluginMethod
    public void sendBook(PluginCall call) {
        File f = lastBook();
        if (f == null) {
            call.reject(Words.t("Fail buku dah tak ada. Buat sekali lagi.", "The book file is gone. Make it again."));
            return;
        }
        if ("share".equals(call.getString("to"))) {
            send(f, "application/pdf");
            call.resolve();
            return;
        }
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf").putExtra(Intent.EXTRA_TITLE, f.getName());
        startActivityForResult(call, i, "bookTo");
    }

    @ActivityCallback
    private void bookTo(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (uri == null) {
            call.resolve(new JSObject());
            return;
        }
        on(heavy, call, () -> {
            File f = lastBook();
            if (f == null) throw new IOException(Words.t("Fail buku dah tak ada. Buat sekali lagi.", "The book file is gone. Make it again."));
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "w")) {
                Files.copy(f.toPath(), out);
            }
            call.resolve(new JSObject().put("saved", true));
        });
    }

    private void send(File f, String mime) {
        Uri u = shared(f);
        Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri("", u));
        getActivity().runOnUiThread(() -> getActivity().startActivity(Intent.createChooser(i, Words.t("Kongsi", "Share"))));
    }

    // ---------- Backup ----------

    @PluginMethod
    public void exportBackup(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/zip")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "timeless-journey.zip"));
        startActivityForResult(call, i, "exportTo");
    }

    @ActivityCallback
    private void exportTo(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (uri == null) {
            call.resolve(new JSObject());
            return;
        }
        keepAwake(true);
        on(heavy, call, () -> {
            try {
                int written;
                try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "w")) {
                    written = BackupZip.write(root, call.getString("manifest", "{}"), out, (d, t) -> progress("export", d, t));
                }
                int readBack;
                try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                    readBack = BackupZip.verify(in, (d, t) -> progress("verify", d, t));
                }
                if (readBack != written) throw new IOException(Words.t("Backup tak lengkap. Cuba simpan di tempat lain.", "The backup is incomplete. Try saving it somewhere else."));
                JSObject r = new JSObject();
                r.put("files", written);
                call.resolve(r);
            } catch (Exception e) {
                try {
                    DocumentsContract.deleteDocument(getContext().getContentResolver(), uri);
                } catch (Exception ignored) {}
                throw e;
            } finally {
                keepAwake(false);
            }
        });
    }

    /** Chooses the file that the automatic backup keeps writing over, and makes the first one. */
    @PluginMethod
    public void chooseAutoBackup(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/zip")
            .putExtra(Intent.EXTRA_TITLE, "timeless-journey-auto.zip")
            .addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
            );
        startActivityForResult(call, i, "autoBackupTo");
    }

    @ActivityCallback
    private void autoBackupTo(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (uri == null) {
            call.resolve(new JSObject());
            return;
        }
        ContentResolver cr = getContext().getContentResolver();
        int both = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
        try {
            cr.takePersistableUriPermission(uri, both);
        } catch (SecurityException e) {
            call.reject(Words.t("Tempat tu tak benarkan app tulis sendiri. Pilih tempat lain, contohnya Google Drive.", "That place doesn't let the app write by itself. Choose another, such as Google Drive."));
            return;
        }
        SharedPreferences p = AutoBackup.prefs(getContext());
        String old = p.getString("uri", null);
        String host = String.valueOf(uri.getAuthority());
        boolean local = host.startsWith("com.android.") || host.startsWith("media");
        p.edit()
            .remove("error")
            .remove("ok")
            .putString("uri", uri.toString())
            .putString("place", host.startsWith("com.google.android.apps.docs") ? "Google Drive" : host.contains("skydrive") ? "OneDrive" : host.contains("dropbox") ? "Dropbox" : local ? Words.t("Dalam phone ni", "On this phone") : Words.t("App lain", "Another app"))
            .putBoolean("cloud", !local)
            .commit();
        if (old != null && !old.equals(uri.toString())) {
            try {
                cr.releasePersistableUriPermission(Uri.parse(old), both);
            } catch (SecurityException ignored) {}
        }
        AutoBackup.schedule(getContext());
        autoBackupNow(call);
    }

    @PluginMethod
    public void autoBackupNow(PluginCall call) {
        keepAwake(true);
        on(heavy, call, () -> {
            try {
                AutoBackup.run(getContext(), true, this::progress);
            } catch (Exception e) {
                // The state that goes back says what went wrong.
            } finally {
                keepAwake(false);
            }
            call.resolve(autoState());
        });
    }

    @PluginMethod
    public void autoBackup(PluginCall call) {
        call.resolve(autoState());
    }

    @PluginMethod
    public void setAutoBackup(PluginCall call) {
        SharedPreferences p = AutoBackup.prefs(getContext());
        if (call.getBoolean("off", false)) {
            // The file itself stays where it is.
            String old = p.getString("uri", null);
            p.edit().clear().commit();
            try {
                if (old != null) getContext()
                    .getContentResolver()
                    .releasePersistableUriPermission(Uri.parse(old), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            } catch (SecurityException ignored) {}
        } else {
            p.edit().putInt("days", call.getInt("days", 7)).putBoolean("wifi", call.getBoolean("wifi", true)).commit();
        }
        AutoBackup.schedule(getContext());
        call.resolve(autoState());
    }

    private JSObject autoState() {
        SharedPreferences p = AutoBackup.prefs(getContext());
        JSObject r = new JSObject();
        r.put("on", p.getString("uri", null) != null);
        // Named when it was chosen, which may have been in the other language.
        String place = p.getString("place", "");
        if (place.equals("Dalam phone ni") || place.equals("On this phone")) place = Words.t("Dalam phone ni", "On this phone");
        if (place.equals("App lain") || place.equals("Another app")) place = Words.t("App lain", "Another app");
        r.put("place", place);
        r.put("cloud", p.getBoolean("cloud", false));
        r.put("wifi", p.getBoolean("wifi", true));
        r.put("days", p.getInt("days", 7));
        r.put("ok", p.getLong("ok", 0));
        r.put("size", p.getLong("size", 0));
        r.put("entries", p.getInt("entries", 0));
        if (p.getString("error", null) != null) r.put("error", p.getString("error", null));
        return r;
    }

    @PluginMethod
    public void openBackup(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        i.putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "application/zip", "application/x-zip-compressed", "application/octet-stream" });
        startActivityForResult(call, i, "backupPicked");
    }

    @ActivityCallback
    private void backupPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (uri == null) {
            call.resolve(new JSObject());
            return;
        }
        keepAwake(true);
        on(heavy, call, () -> {
            try {
                List<BackupZip.Staged> all = unpack(uri);
                JSArray list = new JSArray();
                for (BackupZip.Staged s : all) {
                    JSObject o = new JSObject();
                    o.put("name", s.name);
                    o.put("id", s.id);
                    o.put("size", s.size);
                    list.put(o);
                }
                JSObject r = new JSObject();
                r.put("files", list);
                call.resolve(r);
            } catch (Exception e) {
                BackupZip.deleteTree(staging);
                throw e;
            } finally {
                keepAwake(false);
            }
        });
    }

    private List<BackupZip.Staged> unpack(Uri uri) throws IOException {
        BackupZip.Progress p = (d, t) -> progress("unpack", d, t);
        BackupZip.deleteTree(staging);
        staging.mkdirs();
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            return BackupZip.extract(in, staging, p);
        } catch (ZipException e) {
            BackupZip.deleteTree(staging);
            staging.mkdirs();
            File whole = new File(staging, "whole.zip");
            try (InputStream in = getContext().getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(whole)) {
                copy(in, out);
            }
            List<BackupZip.Staged> all = BackupZip.extract(whole, staging, p);
            whole.delete();
            return all;
        }
    }

    @PluginMethod
    public void readStaged(PluginCall call) {
        on(io, call, () -> {
            JSArray out = new JSArray();
            for (Object id : call.getArray("ids").toList()) out.put(read(MediaFiles.safe(staging, (String) id)));
            JSObject r = new JSObject();
            r.put("texts", out);
            call.resolve(r);
        });
    }

    /** Moves an unpacked file into the journal. A file that is already there is kept. */
    @PluginMethod
    public void adoptStaged(PluginCall call) {
        on(heavy, call, () -> {
            File from = MediaFiles.safe(staging, call.getString("staged"));
            File to = MediaFiles.safe(files.media, call.getString("file"));
            if (!to.exists() && !from.renameTo(to)) throw new IOException(Words.t("Fail tak dapat dipindahkan.", "The file couldn't be moved."));
            String name = call.getString("name", to.getName());
            call.resolve(files.describe(to, call.getString("kind", MediaFiles.kindOf(null, to.getName())), name));
        });
    }

    @PluginMethod
    public void clearStaged(PluginCall call) {
        on(heavy, call, () -> {
            BackupZip.deleteTree(staging);
            call.resolve();
        });
    }

    // ---------- Reminder, lock, launch ----------

    @PluginMethod
    public void setReminder(PluginCall call) {
        if (call.getBoolean("on", false) && Build.VERSION.SDK_INT >= 33 && getPermissionState("notify") != PermissionState.GRANTED) {
            requestPermissionForAlias("notify", call, "notifyAnswered");
        } else {
            saveReminder(call);
        }
    }

    @PermissionCallback
    private void notifyAnswered(PluginCall call) {
        if (getPermissionState("notify") == PermissionState.GRANTED) saveReminder(call);
        else call.reject(Words.t("Notifikasi tak dibenarkan. Buka Tetapan telefon untuk benarkan.", "Notifications aren't allowed. Open your phone's Settings to allow them."));
    }

    private void saveReminder(PluginCall call) {
        getContext()
            .getSharedPreferences(ReminderReceiver.PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean("on", call.getBoolean("on", false))
            .putString("times", call.getString("times", "1260"))
            .putInt("turn", 0)
            .putString("prompts", call.getString("prompts", "What happened today?"))
            .commit();
        ReminderReceiver.schedule(getContext());
        call.resolve();
    }

    // ---------- Letters ----------

    @PluginMethod
    public void setLetters(PluginCall call) {
        LetterReceiver.keep(getContext(), call.getArray("list", new JSArray()).toString());
        if (call.getBoolean("ask", false) && Build.VERSION.SDK_INT >= 33 && getPermissionState("notify") != PermissionState.GRANTED) {
            requestPermissionForAlias("notify", call, "lettersAnswered");
        } else {
            lettersAnswered(call);
        }
    }

    /** The letters are kept and will open whatever the answer was. */
    @PermissionCallback
    private void lettersAnswered(PluginCall call) {
        call.resolve(new JSObject().put("allowed", getContext().getSystemService(NotificationManager.class).areNotificationsEnabled()));
    }

    // ---------- Widget ----------

    @PluginMethod
    public void setWidget(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(MemoryWidget.PREFS, Context.MODE_PRIVATE);
        p.edit()
            .putString("day", call.getString("day", ""))
            .putString("today", call.getString("today", ""))
            .putString("next", call.getString("next", ""))
            .putBoolean("photos", call.getBoolean("photos", false))
            .commit();
        on(previews, call, () -> {
            MemoryWidget.draw(getContext(), false);
            call.resolve();
        });
    }

    @PluginMethod
    public void addWidget(PluginCall call) {
        AppWidgetManager m = AppWidgetManager.getInstance(getContext());
        if (!m.isRequestPinAppWidgetSupported()) {
            call.reject(Words.t("Tekan lama dekat home screen, pilih Widget, kemudian cari Timeless Journey.", "Press and hold the home screen, choose Widgets, then look for Timeless Journey."));
            return;
        }
        m.requestPinAppWidget(new ComponentName(getContext(), "capture".equals(call.getString("kind")) ? CaptureWidget.class : MemoryWidget.class), null, null);
        call.resolve();
    }

    @PluginMethod
    public void fingerprint(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            BiometricPrompt prompt = new BiometricPrompt.Builder(getContext())
                .setTitle(Words.t("Buka Timeless Journey", "Open Timeless Journey"))
                .setNegativeButton(Words.t("Guna PIN", "Use PIN"), getContext().getMainExecutor(), (d, w) -> answer(call, false))
                .build();
            prompt.authenticate(
                new CancellationSignal(),
                getContext().getMainExecutor(),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                        answer(call, true);
                    }

                    @Override
                    public void onAuthenticationError(int code, CharSequence message) {
                        answer(call, false);
                    }
                }
            );
        });
    }

    private static void answer(PluginCall call, boolean ok) {
        JSObject r = new JSObject();
        r.put("ok", ok);
        call.resolve(r);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        getActivity().setIntent(intent);
        notifyListeners("launch", new JSObject(), true);
    }

    /** What the app was opened for: a shortcut, the reminder, or photos shared from another app. */
    @PluginMethod
    public void language(PluginCall call) {
        call.resolve(new JSObject().put("lang", Words.lang()));
    }

    @PluginMethod
    public void setLanguage(PluginCall call) {
        on(io, call, () -> {
            Words.set(getContext().getApplicationContext(), call.getString("lang", "ms"));
            call.resolve();
            CaptureWidget.draw(getContext());
            MemoryWidget.draw(getContext(), false);
        });
    }

    /** Whether the opening film should play: only when the app was started from its icon. */
    @PluginMethod
    public void freshStart(PluginCall call) {
        call.resolve(new JSObject().put("fresh", ((MainActivity) getActivity()).fresh));
    }

    @SuppressWarnings("deprecation")
    @PluginMethod
    public void takeLaunch(PluginCall call) {
        Intent i = getActivity().getIntent();
        JSObject r = new JSObject();
        String action = i == null || i.getAction() == null ? "" : i.getAction();
        boolean old = i != null && (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (!old && (action.equals(Intent.ACTION_SEND) || action.equals(Intent.ACTION_SEND_MULTIPLE))) {
            JSONArray uris = new JSONArray();
            if (action.equals(Intent.ACTION_SEND)) {
                Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
                if (u != null) uris.put(u.toString());
            } else {
                ArrayList<Uri> all = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (all != null) for (Uri u : all) uris.put(u.toString());
            }
            r.put("action", "share");
            r.put("uris", uris);
            CharSequence text = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (text != null) r.put("text", text.toString());
            if (i.getStringExtra(Intent.EXTRA_SUBJECT) != null) r.put("subject", i.getStringExtra(Intent.EXTRA_SUBJECT));
        } else if (!old && action.matches("write|video|photo|voice|entry|letter|settings|snap")) {
            r.put("action", action);
            if (i.getStringExtra("id") != null) r.put("id", i.getStringExtra("id"));
            if (i.getStringExtra("prompt") != null) r.put("prompt", i.getStringExtra("prompt"));
        }
        getActivity().setIntent(new Intent(Intent.ACTION_MAIN));
        call.resolve(r);
    }

    @Override
    protected void handleOnDestroy() {
        if (looking != null) looking.finish();
        if (picking != null) picking.finish(null);
        enough = true;
        // Keep what was recorded; the next start finds it through recoverCapture.
        File f = endVoice(true);
        if (f != null) pending().edit().putString("file", f.getName()).commit();
        super.handleOnDestroy();
    }
}
