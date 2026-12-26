package com.hamzahkojai.timelessjourney;

import static org.junit.Assert.*;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.provider.MediaStore;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Runs on a phone: finds albums and songs the way the pickers do. */
@RunWith(AndroidJUnit4.class)
public class PhoneLibraryTest {

    private ContentResolver cr;
    private PhoneLibrary library;
    private final List<Uri> made = new ArrayList<>();

    @Before
    public void open() {
        var test = InstrumentationRegistry.getInstrumentation();
        cr = test.getTargetContext().getContentResolver();
        library = new PhoneLibrary(cr);
        for (String p : new String[] { "READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO", "READ_MEDIA_AUDIO" }) {
            test.getUiAutomation().grantRuntimePermission(test.getTargetContext().getPackageName(), "android.permission." + p);
        }
    }

    @After
    public void close() {
        for (Uri u : made) cr.delete(u, null, null);
    }

    private void put(Uri table, String name, String mime, String folder, boolean liked, byte[] data) throws Exception {
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, folder);
        if (liked) v.put(MediaStore.MediaColumns.IS_FAVORITE, 1);
        Uri u = cr.insert(table, v);
        made.add(u);
        try (OutputStream out = cr.openOutputStream(u)) {
            out.write(data);
        }
    }

    private static JSObject find(JSArray all, String key, String value) throws Exception {
        for (int i = 0; i < all.length(); i++) {
            JSObject o = JSObject.fromJSONObject(all.getJSONObject(i));
            if (value.equals(o.getString(key))) return o;
        }
        return null;
    }

    @Test
    public void photosAreSortedIntoAlbums() throws Exception {
        byte[] photo;
        try (InputStream in = InstrumentationRegistry.getInstrumentation().getContext().getAssets().open("photo.jpg")) {
            photo = in.readAllBytes();
        }
        Uri table = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        put(table, "tj-one.jpg", "image/jpeg", "Pictures/TjTest", false, photo);
        put(table, "tj-two.jpg", "image/jpeg", "Pictures/TjTest", true, photo);
        library.refresh();
        JSObject album = find(library.albums(), "name", "TjTest");
        assertNotNull(album);
        assertEquals(2, album.getInt("count"));
        assertEquals(2, library.page(album.getString("id"), 0, 50).length());
        assertEquals(1, library.page(album.getString("id"), 1, 50).length());
        JSObject liked = find(library.albums(), "id", "liked");
        assertNotNull(liked);
        assertEquals((int) liked.getInt("count"), library.page("liked", 0, 10_000).length());
        assertEquals(library.total(), library.page("all", 0, 100_000).length());
    }

    /** A WAV file with nothing but silence. */
    private static byte[] silence(int seconds) throws Exception {
        int size = 8000 * seconds;
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        DataOutputStream o = new DataOutputStream(b);
        o.writeBytes("RIFF");
        o.writeInt(Integer.reverseBytes(36 + size));
        o.writeBytes("WAVEfmt ");
        o.writeInt(Integer.reverseBytes(16));
        o.writeInt(Integer.reverseBytes(0x00010001));
        o.writeInt(Integer.reverseBytes(8000));
        o.writeInt(Integer.reverseBytes(8000));
        o.writeInt(Integer.reverseBytes(0x00080001));
        o.writeBytes("data");
        o.writeInt(Integer.reverseBytes(size));
        byte[] quiet = new byte[size];
        java.util.Arrays.fill(quiet, (byte) 128);
        o.write(quiet);
        return b.toByteArray();
    }

    /** The phone reads how long a file is only some time after it is written. */
    private boolean known(Uri u) {
        try (Cursor c = cr.query(u, new String[] { MediaStore.MediaColumns.DURATION }, null, null, null)) {
            return c.moveToFirst() && !c.isNull(0);
        }
    }

    @Test
    public void songsAreListedWithoutShortSounds() throws Exception {
        Uri table = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        put(table, "tj-song.wav", "audio/x-wav", "Music/TjTest", false, silence(40));
        put(table, "tj-beep.wav", "audio/x-wav", "Music/TjTest", false, silence(3));
        for (int i = 0; i < 60 && made.stream().anyMatch(u -> !known(u)); i++) SystemClock.sleep(1000);
        JSArray songs = library.songs();
        JSObject song = find(songs, "title", "tj-song");
        assertNotNull(song);
        assertEquals(40_000, (int) song.getInt("duration"), 500);
        assertNull(find(songs, "title", "tj-beep"));
        try (ParcelFileDescriptor f = cr.openFileDescriptor(Uri.parse(song.getString("uri")), "r")) {
            assertTrue(f.getStatSize() > 300_000);
        }
    }
}
