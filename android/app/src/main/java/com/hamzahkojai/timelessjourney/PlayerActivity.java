package com.hamzahkojai.timelessjourney;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.MediaController;
import android.widget.VideoView;
import java.io.File;

/** Plays a video straight from its file, however long it is. */
public class PlayerActivity extends Activity {

    private VideoView video;
    private int position = 0;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF000000);
        video = new VideoView(this);
        root.addView(video, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        setContentView(root);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = root.getWindowInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        }
        if (state != null) position = state.getInt("position");
        MediaController controls = new MediaController(this);
        controls.setAnchorView(video);
        video.setMediaController(controls);
        String uri = getIntent().getStringExtra("uri");
        if (uri != null) video.setVideoURI(Uri.parse(uri));
        else video.setVideoPath(new File(getIntent().getStringExtra("path")).getAbsolutePath());
        video.setOnCompletionListener(p -> finish());
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (position > 0) video.seekTo(position);
        video.start();
    }

    @Override
    protected void onPause() {
        position = video.getCurrentPosition();
        video.pause();
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putInt("position", position);
    }
}
