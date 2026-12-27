package com.hamzahkojai.timelessjourney;

import static org.junit.Assert.*;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Log;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import com.getcapacitor.JSObject;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Runs on a phone: brings a photo and a video in from the gallery the way the app does. */
@RunWith(AndroidJUnit4.class)
public class MediaFilesTest {

    private Context app;
    private File root;
    private MediaFiles files;
    private Uri made;

    @Before
    public void open() {
        app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        root = new File(app.getCacheDir(), "test-journal");
        files = new MediaFiles(app, root);
        for (String p : new String[] { "READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO", "ACCESS_MEDIA_LOCATION" }) {
            InstrumentationRegistry.getInstrumentation().getUiAutomation().grantRuntimePermission(app.getPackageName(), "android.permission." + p);
        }
    }

    @After
    public void close() {
        if (made != null) app.getContentResolver().delete(made, null, null);
        BackupZip.deleteTree(root);
    }

    private JSObject bring(String asset, String mime, Uri table) throws Exception {
        ContentResolver cr = app.getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, "test-" + asset);
        v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        made = cr.insert(table, v);
        try (
            InputStream in = InstrumentationRegistry.getInstrumentation().getContext().getAssets().open(asset);
            OutputStream out = cr.openOutputStream(made)
        ) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
        JSObject r = files.importUri(made, "abc", (d, t) -> {});
        Log.i("MediaFilesTest", r.toString());
        return r;
    }

    private void checkGalleryThumb() throws Exception {
        File dir = new File(root, "gallery");
        File f = files.galleryThumb(made, dir);
        assertNotNull(BitmapFactory.decodeFile(f.getPath()));
        assertEquals(f, files.galleryThumb(made, dir));
        assertEquals(1, dir.list().length);
        assertTrue(files.readSmall(made, 320).getWidth() > 10);
    }

    @Test
    public void photoKeepsItsTimeAndPlace() throws Exception {
        JSObject r = bring("photo.jpg", "image/jpeg", MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
        assertEquals("image", r.getString("kind"));
        checkGalleryThumb();
        assertEquals("2026:12:23 16:25:10", r.getString("exifDate"));
        assertEquals(5.4164, r.getDouble("lat"), 0.001);
        assertEquals(100.3327, r.getDouble("lon"), 0.001);
        assertTrue(new File(files.thumbs, r.getString("thumb")).length() > 1000);
        files.delete(r.getString("file"));
        assertEquals(0, files.media.list().length + files.thumbs.list().length);
    }

    @Test
    public void videoKeepsItsTimeAndPlace() throws Exception {
        JSObject r = bring("video.mp4", "video/mp4", MediaStore.Video.Media.EXTERNAL_CONTENT_URI);
        assertEquals("video", r.getString("kind"));
        checkGalleryThumb();
        assertTrue(r.getString("videoDate").startsWith("20261220T124700"));
        assertTrue(r.getString("videoLocation").startsWith("+03.1478+101.6937"));
        assertTrue(r.getLong("duration") >= 3900);
        assertTrue(new File(files.thumbs, r.getString("thumb")).length() > 1000);
    }
}
