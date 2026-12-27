package com.hamzahkojai.timelessjourney;

import static org.junit.Assert.*;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.ExifInterface;
import android.net.Uri;
import android.provider.MediaStore;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import com.getcapacitor.JSArray;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Runs on a phone: finds the photos of this day in other years, and keeps small copies of picked ones. */
@RunWith(AndroidJUnit4.class)
public class OldPhotosPhoneTest {

    private Context ctx;
    private ContentResolver cr;
    private File root;
    private OldPhotos old;
    private final List<Uri> made = new ArrayList<>();

    @Before
    public void open() {
        var test = InstrumentationRegistry.getInstrumentation();
        ctx = test.getTargetContext();
        cr = ctx.getContentResolver();
        for (String p : new String[] { "READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO" }) test.getUiAutomation().grantRuntimePermission(ctx.getPackageName(), "android.permission." + p);
        root = new File(ctx.getCacheDir(), "old-test");
        BackupZip.deleteTree(root);
        root.mkdirs();
        old = new OldPhotos(ctx, root);
    }

    @After
    public void close() {
        for (Uri u : made) cr.delete(u, null, null);
        BackupZip.deleteTree(root);
    }

    /** A photo of 1600 by 1200 with a date inside, as a camera writes it. */
    private Uri photo(String name, String folder, LocalDate day) throws Exception {
        File f = File.createTempFile("photo", ".jpg", ctx.getCacheDir());
        try (OutputStream out = new FileOutputStream(f)) {
            Bitmap.createBitmap(1600, 1200, Bitmap.Config.ARGB_8888).compress(Bitmap.CompressFormat.JPEG, 80, out);
        }
        if (day != null) {
            ExifInterface x = new ExifInterface(f.getPath());
            x.setAttribute(ExifInterface.TAG_DATETIME_ORIGINAL, day.toString().replace('-', ':') + " 10:20:30");
            x.saveAttributes();
        }
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        v.put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg");
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, folder);
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri u = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        made.add(u);
        try (OutputStream out = cr.openOutputStream(u)) {
            Files.copy(f.toPath(), out);
        }
        v.clear();
        v.put(MediaStore.MediaColumns.IS_PENDING, 0);
        cr.update(u, v, null, null);
        f.delete();
        return u;
    }

    @Test
    public void thisDayInOtherYearsIsFound() throws Exception {
        LocalDate today = LocalDate.of(2026, 12, 27);
        Uri yes = photo("tj-a.jpg", "DCIM/Camera", LocalDate.of(2023, 12, 27));
        Uri close = photo("tj-b.jpg", "DCIM/Camera", LocalDate.of(2022, 12, 25));
        Uri chat = photo("IMG-20211227-WA0001.jpg", "Pictures/TjChat", null);
        photo("tj-c.jpg", "DCIM/Camera", LocalDate.of(2023, 7, 1));
        photo("tj-d.jpg", "DCIM/Camera", today);
        photo("tj-e.jpg", "DCIM/Screenshots", LocalDate.of(2023, 12, 27));
        JSArray found = old.onPhone(today, 3);
        for (int i = 0; i < 4 && found.length() < 3; i++) found = old.onPhone(today, 3);
        List<String> ids = new ArrayList<>();
        for (int i = 0; i < found.length(); i++) ids.add(found.getJSONObject(i).getString("id"));
        assertEquals(found.toString(), 3, ids.size());
        for (Uri u : List.of(yes, close, chat)) assertTrue(u + " in " + ids, ids.stream().anyMatch(s -> s.endsWith("/" + u.getLastPathSegment())));
        File big = old.picture(new MediaFiles(ctx, root), Uri.parse(ids.get(0)), 1440);
        assertEquals(1440, BitmapFactory.decodeFile(big.getPath()).getWidth());
    }

    @Test
    public void pickedPhotosAreKeptSmallAndCanBeDropped() throws Exception {
        Uri a = photo("tj-f.jpg", "DCIM/Camera", LocalDate.of(2020, 5, 4)), b = photo("tj-g.jpg", "DCIM/Camera", null);
        assertEquals(OldPhotos.Added.NEW, old.add(a));
        assertEquals(OldPhotos.Added.SAME, old.add(a));
        assertEquals(OldPhotos.Added.UNDATED, old.add(b));
        // Another start of the app reads the same list.
        JSArray kept = new OldPhotos(ctx, root).kept();
        assertEquals(1, kept.length());
        File small = new File(root, "throwback/" + kept.getJSONObject(0).getString("file"));
        int wide = BitmapFactory.decodeFile(small.getPath()).getWidth();
        assertTrue("width " + wide, wide >= 720 && wide <= 1080);
        // The way a small copy goes into the journal when the photo itself can't be had.
        assertEquals("image", new MediaFiles(ctx, root).importUri(Uri.fromFile(small), "tj-small", (d, t) -> {}).getString("kind"));
        old.drop(Set.of(kept.getJSONObject(0).getString("id")));
        assertEquals(0, old.kept().length());
        assertFalse(small.exists());
        assertEquals(OldPhotos.Added.NEW, old.add(a));
    }
}
