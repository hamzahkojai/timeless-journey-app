package com.hamzahkojai.timelessjourney;

import android.Manifest;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.media.ThumbnailUtils;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Size;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ImageCapture;
import androidx.camera.core.ImageCaptureException;
import androidx.camera.video.FallbackStrategy;
import androidx.camera.video.FileOutputOptions;
import androidx.camera.video.Quality;
import androidx.camera.video.QualitySelector;
import androidx.camera.video.Recording;
import androidx.camera.video.VideoRecordEvent;
import androidx.camera.view.CameraController;
import androidx.camera.view.LifecycleCameraController;
import androidx.camera.view.PreviewView;
import androidx.camera.view.video.AudioConfig;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Random;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;

/** The camera and a place to write, straight from the home screen. What is caught here waits in a list until the journal takes it. */
public class CaptureActivity extends AppCompatActivity {

    static final String PREFS = "snap";

    private final ExecutorService pictures = Executors.newSingleThreadExecutor();
    /** Left from an earlier time. With a PIN on they aren't shown, only kept. */
    private final List<String> before = new ArrayList<>();
    private final List<String> shots = new ArrayList<>();
    private String textBefore = "";
    private File media;
    private LifecycleCameraController camera;
    private Recording recording;
    private boolean video = false;
    private boolean busy = false;
    private boolean leaving = false;
    private boolean kept = false;
    private EditText words;

    private final ActivityResultLauncher<String[]> ask = registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), (r) -> openCamera());

    // ---------- What is waiting ----------

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static List<String> waiting(Context ctx) {
        List<String> out = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(prefs(ctx).getString("files", "[]"));
            for (int i = 0; i < a.length(); i++) out.add(a.getString(i));
        } catch (org.json.JSONException ignored) {}
        return out;
    }

    private void keep() {
        List<String> all = new ArrayList<>(before);
        all.addAll(shots);
        String text = (textBefore + "\n" + words.getText()).trim();
        prefs(this).edit().putString("files", new JSONArray(all).toString()).putString("text", text).commit();
    }

    private boolean any() {
        return !shots.isEmpty() || words.getText().toString().trim().length() > 0;
    }

    // ---------- The screen ----------

    @Override
    protected void attachBaseContext(Context base) {
        super.attachBaseContext(Words.in(base));
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        EdgeToEdge.enable(this);
        setContentView(R.layout.capture);
        View root = findViewById(R.id.root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, all) -> {
            Insets i = all.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        media = new File(getFilesDir(), "journal/media");
        media.mkdirs();
        words = findViewById(R.id.words);

        boolean secret = state == null && !getSharedPreferences(MemoryWidget.PREFS, MODE_PRIVATE).getBoolean("photos", true);
        (secret ? before : shots).addAll(waiting(this));
        String text = prefs(this).getString("text", "");
        if (secret) textBefore = text;
        else if (state == null) words.setText(text);

        findViewById(R.id.shut).setOnClickListener((v) -> leave());
        findViewById(R.id.done).setOnClickListener((v) -> go(false));
        findViewById(R.id.gallery).setOnClickListener((v) -> go(true));
        findViewById(R.id.flip).setOnClickListener((v) -> flip());
        findViewById(R.id.shutter).setOnClickListener((v) -> shoot());
        findViewById(R.id.photo).setOnClickListener((v) -> mode(false));
        findViewById(R.id.video).setOnClickListener((v) -> mode(true));
        findViewById(R.id.allow).setOnClickListener((v) -> allow());
        getOnBackPressedDispatcher()
            .addCallback(
                this,
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        leave();
                    }
                }
            );
        mode(false);
        strip();
        openCamera();
        if (state == null && !has(Manifest.permission.CAMERA)) ask.launch(new String[] { Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO });
    }

    private boolean has(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private void allow() {
        // Once refused for good, only the phone's own settings can bring it back.
        if (shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) ask.launch(new String[] { Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO });
        else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (camera == null) openCamera();
        if (!kept) return;
        kept = false;
        // The journal may have taken it all in the meantime. Then this starts afresh.
        if (prefs(this).contains("files")) return;
        before.clear();
        shots.clear();
        textBefore = "";
        words.setText("");
        strip();
    }

    private void openCamera() {
        boolean ok = has(Manifest.permission.CAMERA);
        findViewById(R.id.refused).setVisibility(ok ? View.GONE : View.VISIBLE);
        findViewById(R.id.shutter).setEnabled(ok);
        findViewById(R.id.flip).setVisibility(ok ? View.VISIBLE : View.GONE);
        if (!ok || camera != null) return;
        camera = new LifecycleCameraController(this);
        camera.setVideoCaptureQualitySelector(QualitySelector.from(Quality.FHD, FallbackStrategy.lowerQualityOrHigherThan(Quality.FHD)));
        camera.setEnabledUseCases(video ? CameraController.VIDEO_CAPTURE : CameraController.IMAGE_CAPTURE);
        camera.bindToLifecycle(this);
        ((PreviewView) findViewById(R.id.preview)).setController(camera);
    }

    private void mode(boolean film) {
        if (recording != null || busy) return;
        video = film;
        findViewById(R.id.photo).setSelected(!film);
        findViewById(R.id.video).setSelected(film);
        findViewById(R.id.shutter).setActivated(film);
        findViewById(R.id.shutter).setContentDescription(getString(film ? R.string.snap_record : R.string.snap_shoot));
        if (camera != null) camera.setEnabledUseCases(film ? CameraController.VIDEO_CAPTURE : CameraController.IMAGE_CAPTURE);
    }

    private void flip() {
        if (camera == null || recording != null || busy) return;
        CameraSelector other = camera.getCameraSelector() == CameraSelector.DEFAULT_BACK_CAMERA ? CameraSelector.DEFAULT_FRONT_CAMERA : CameraSelector.DEFAULT_BACK_CAMERA;
        if (camera.hasCamera(other)) camera.setCameraSelector(other);
    }

    private static String newId() {
        return Long.toString(System.currentTimeMillis(), 36) + "-" + Long.toString(new Random().nextInt(Integer.MAX_VALUE), 36);
    }

    private void shoot() {
        if (camera == null || busy) return;
        if (recording != null) {
            recording.stop();
            return;
        }
        if (!camera.isImageCaptureEnabled() && !camera.isVideoCaptureEnabled()) return;
        findViewById(R.id.shutter).performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
        busy = true;
        if (video) film();
        else photo();
    }

    private void photo() {
        File f = new File(media, newId() + ".jpg");
        View flash = findViewById(R.id.flash);
        flash.setAlpha(0.8f);
        flash.animate().alpha(0).setDuration(260);
        camera.takePicture(
            new ImageCapture.OutputFileOptions.Builder(f).build(),
            getMainExecutor(),
            new ImageCapture.OnImageSavedCallback() {
                @Override
                public void onImageSaved(@NonNull ImageCapture.OutputFileResults r) {
                    caught(f);
                }

                @Override
                public void onError(@NonNull ImageCaptureException e) {
                    missed(f);
                }
            }
        );
    }

    private void film() {
        File f = new File(media, newId() + ".mp4");
        TextView clock = findViewById(R.id.clock);
        try {
            recording = camera.startRecording(
                new FileOutputOptions.Builder(f).build(),
                has(Manifest.permission.RECORD_AUDIO) ? AudioConfig.create(true) : AudioConfig.AUDIO_DISABLED,
                getMainExecutor(),
                (e) -> {
                    if (e instanceof VideoRecordEvent.Finalize) {
                        recording = null;
                        clock.setVisibility(View.GONE);
                        findViewById(R.id.shutter).setSelected(false);
                        getWindow().getDecorView().setKeepScreenOn(false);
                        // One that was cut short, by a call or a full phone, is still worth keeping.
                        if (f.length() > 0 && ((VideoRecordEvent.Finalize) e).getError() != VideoRecordEvent.Finalize.ERROR_NO_VALID_DATA) caught(f);
                        else missed(f);
                    } else {
                        long s = e.getRecordingStats().getRecordedDurationNanos() / 1_000_000_000L;
                        clock.setText(String.format(Locale.ROOT, "%d:%02d", s / 60, s % 60));
                    }
                }
            );
        } catch (RuntimeException e) {
            missed(f);
            return;
        }
        busy = false;
        clock.setText("0:00");
        clock.setVisibility(View.VISIBLE);
        findViewById(R.id.shutter).setSelected(true);
        getWindow().getDecorView().setKeepScreenOn(true);
    }

    private void caught(File f) {
        busy = false;
        shots.add(f.getName());
        keep();
        if (isDestroyed()) return;
        strip();
        if (leaving) go(false);
    }

    private void missed(File f) {
        busy = false;
        leaving = false;
        f.delete();
        Toast.makeText(this, R.string.snap_missed, Toast.LENGTH_LONG).show();
    }

    /** What has been caught so far, in a row above the words. */
    private void strip() {
        LinearLayout row = findViewById(R.id.strip);
        row.removeAllViews();
        float dp = getResources().getDisplayMetrics().density;
        for (String name : shots) {
            ImageView v = new ImageView(this);
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams((int) (56 * dp), (int) (56 * dp));
            p.setMarginEnd((int) (8 * dp));
            v.setLayoutParams(p);
            v.setScaleType(ImageView.ScaleType.CENTER_CROP);
            v.setBackgroundResource(R.drawable.snap_thumb);
            v.setClipToOutline(true);
            v.setContentDescription(getString(R.string.snap_remove));
            v.setOnClickListener((x) -> remove(name));
            row.addView(v);
            pictures.execute(() -> {
                Bitmap b = small(new File(media, name));
                runOnUiThread(() -> v.setImageBitmap(b));
            });
        }
        findViewById(R.id.strips).setVisibility(shots.isEmpty() ? View.GONE : View.VISIBLE);
        findViewById(R.id.done).setActivated(!shots.isEmpty());
    }

    private static Bitmap small(File f) {
        try {
            if (f.getName().endsWith(".mp4")) return ThumbnailUtils.createVideoThumbnail(f, new Size(240, 240), null);
            return ImageDecoder.decodeBitmap(ImageDecoder.createSource(f), (d, info, s) -> {
                d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                d.setTargetSampleSize(Math.max(1, Math.min(info.getSize().getWidth(), info.getSize().getHeight()) / 240));
            });
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    private void remove(String name) {
        new AlertDialog.Builder(this)
            .setTitle(R.string.snap_remove_ask)
            .setPositiveButton(R.string.snap_remove_yes, (d, w) -> {
                shots.remove(name);
                keep();
                new File(media, name).delete();
                strip();
            })
            .setNegativeButton(R.string.snap_cancel, null)
            .show();
    }

    // ---------- Leaving ----------

    /** Hands everything to the journal, which asks for the PIN first when there is one. */
    private void go(boolean gallery) {
        if (recording != null || busy) {
            leaving = true;
            if (recording != null) recording.stop();
            return;
        }
        keep();
        prefs(this).edit().putBoolean("gallery", gallery).commit();
        startActivity(new Intent(this, MainActivity.class).setAction("snap").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finishAndRemoveTask();
    }

    private void leave() {
        if (recording != null) {
            recording.stop();
            return;
        }
        if (busy) return;
        if (!any()) {
            keep();
            finishAndRemoveTask();
            return;
        }
        new AlertDialog.Builder(this)
            .setTitle(R.string.snap_leave)
            .setPositiveButton(R.string.snap_later, (d, w) -> {
                keep();
                finishAndRemoveTask();
            })
            .setNegativeButton(R.string.snap_drop, (d, w) -> {
                List<String> gone = new ArrayList<>(shots);
                shots.clear();
                words.setText("");
                keep();
                for (String name : gone) new File(media, name).delete();
                finishAndRemoveTask();
            })
            .show();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (isFinishing()) return;
        keep();
        kept = true;
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        pictures.shutdown();
    }
}
