package com.hamzahkojai.timelessjourney;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.media.ExifInterface;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Size;
import android.webkit.MimeTypeMap;
import com.getcapacitor.JSObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;

/** Copies media into the journal, reads when and where it was made, and draws the previews. */
final class MediaFiles {

    private static final int THUMB = 720;
    private static final int VIEW = 2048;

    private final Context ctx;
    final File media;
    final File thumbs;

    MediaFiles(Context ctx, File root) {
        this.ctx = ctx;
        media = new File(root, "media");
        thumbs = new File(root, "thumbs");
        media.mkdirs();
        thumbs.mkdirs();
    }

    static String kindOf(String mime, String name) {
        String m = mime == null ? "" : mime;
        if (m.startsWith("image/")) return "image";
        if (m.startsWith("video/")) return "video";
        if (m.startsWith("audio/") || m.equals("application/ogg")) return "audio";
        String guess = MimeTypeMap.getSingleton().getMimeTypeFromExtension(BackupZip.ext(name).replace(".", ""));
        if (guess != null && !guess.equals(mime)) return kindOf(guess, "");
        return "file";
    }

    /** Copies a picked item in. `id` becomes the file name. */
    JSObject importUri(Uri uri, String id, BackupZip.Progress progress) throws IOException {
        ContentResolver cr = ctx.getContentResolver();
        String name = null;
        long size = 0;
        long dateTaken = 0;
        long modified = 0;
        try (Cursor c = cr.query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                name = text(c, OpenableColumns.DISPLAY_NAME);
                size = number(c, OpenableColumns.SIZE);
                dateTaken = number(c, MediaStore.MediaColumns.DATE_TAKEN);
                modified = number(c, MediaStore.MediaColumns.DATE_MODIFIED) * 1000;
                if (modified == 0) modified = number(c, DocumentsContract.Document.COLUMN_LAST_MODIFIED);
            }
        } catch (RuntimeException ignored) {
            // Some providers refuse the query but still open the file.
        }
        if (name == null) name = uri.getLastPathSegment() == null ? "fail" : uri.getLastPathSegment();
        String mime = cr.getType(uri);
        String kind = kindOf(mime, name);
        if (kind.equals("file")) throw new IOException(Words.t("Jenis fail ini tak disokong: ", "This file type isn't supported: ") + name);
        String ext = BackupZip.ext(name);
        if (ext.isEmpty()) {
            String e = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime);
            ext = e == null ? "" : "." + e;
        }
        File target = new File(media, id + ext);
        File tmp = new File(media, id + ext + ".tmp");
        try (InputStream in = openOriginal(uri); OutputStream out = new FileOutputStream(tmp)) {
            if (in == null) throw new IOException(Words.t("Fail tak boleh dibuka: ", "The file can't be opened: ") + name);
            byte[] buf = new byte[1 << 16];
            long done = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                done += n;
                progress.at(done, size);
            }
        } catch (IOException | RuntimeException e) {
            tmp.delete();
            throw e instanceof IOException ? (IOException) e : new IOException(e);
        }
        if (!tmp.renameTo(target)) throw new IOException(Words.t("Fail tak dapat disimpan: ", "The file couldn't be saved: ") + name);
        JSObject r = describe(target, kind, name);
        if (dateTaken > 0) r.put("dateTaken", dateTaken);
        if (modified > 0) r.put("modified", modified);
        return r;
    }

    /** Android hides GPS from picked photos unless the original is asked for. */
    private InputStream openOriginal(Uri uri) throws IOException {
        ContentResolver cr = ctx.getContentResolver();
        Uri u = uri;
        try {
            if (DocumentsContract.isDocumentUri(ctx, uri)) {
                Uri m = MediaStore.getMediaUri(ctx, uri);
                if (m != null) u = m;
            }
            if (MediaStore.AUTHORITY.equals(u.getAuthority())) {
                InputStream in = cr.openInputStream(MediaStore.setRequireOriginal(u));
                if (in != null) return in;
            }
        } catch (IOException | RuntimeException ignored) {
            // No permission for the original: the copy still works, without GPS.
        }
        return cr.openInputStream(uri);
    }

    /** Reads metadata and writes previews for a file that is already in the media folder. */
    JSObject describe(File f, String kind, String name) {
        JSObject r = new JSObject();
        String base = f.getName().replaceAll("\\.[^.]*$", "");
        r.put("id", base);
        r.put("file", f.getName());
        r.put("kind", kind);
        r.put("name", name);
        r.put("size", f.length());
        if (kind.equals("image")) describeImage(f, base, r);
        else describeAv(f, base, kind.equals("video"), r);
        return r;
    }

    private void describeImage(File f, String base, JSObject r) {
        try {
            ExifInterface exif = new ExifInterface(f.getAbsolutePath());
            String date = exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL);
            if (date == null) date = exif.getAttribute(ExifInterface.TAG_DATETIME_DIGITIZED);
            if (date == null) date = exif.getAttribute(ExifInterface.TAG_DATETIME);
            if (date != null) r.put("exifDate", date);
            float[] ll = new float[2];
            if (exif.getLatLong(ll)) {
                r.put("lat", (double) ll[0]);
                r.put("lon", (double) ll[1]);
            }
        } catch (IOException | RuntimeException ignored) {
            // No EXIF, for example a screenshot or a WhatsApp photo.
        }
        try {
            int[] size = new int[2];
            Bitmap view = decode(f, VIEW, size);
            r.put("w", view.getWidth());
            r.put("h", view.getHeight());
            String ext = BackupZip.ext(f.getName());
            boolean web = ext.matches("\\.(jpe?g|png|webp|gif)");
            if (!web || (Math.max(size[0], size[1]) > VIEW * 1.25 && !ext.equals(".gif"))) {
                r.put("view", save(view, "v_" + base, view.hasAlpha()));
            }
            r.put("thumb", save(shrink(view, THUMB), "t_" + base, view.hasAlpha()));
        } catch (IOException | RuntimeException | OutOfMemoryError e) {
            r.put("broken", true);
        }
    }

    private void describeAv(File f, String base, boolean video, JSObject r) {
        MediaMetadataRetriever m = new MediaMetadataRetriever();
        try {
            m.setDataSource(f.getAbsolutePath());
            String ms = m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (ms != null) r.put("duration", Long.parseLong(ms));
            String title = m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
            String artist = m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
            if (title != null) r.put("title", title);
            if (artist != null) r.put("artist", artist);
            if (video) {
                String date = m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DATE);
                if (date != null) r.put("videoDate", date);
                String loc = m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_LOCATION);
                if (loc != null) r.put("videoLocation", loc);
                // Many videos open on black, so the preview comes from a little way in.
                long in = ms == null ? 0 : Math.min(5_000_000, Long.parseLong(ms) * 100);
                Bitmap frame = m.getScaledFrameAtTime(in, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, THUMB, THUMB);
                if (frame == null) frame = m.getScaledFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, THUMB, THUMB);
                if (frame != null) {
                    r.put("w", frame.getWidth());
                    r.put("h", frame.getHeight());
                    r.put("thumb", save(frame, "t_" + base, false));
                }
            } else {
                byte[] art = m.getEmbeddedPicture();
                if (art != null) {
                    Bitmap b = android.graphics.BitmapFactory.decodeByteArray(art, 0, art.length);
                    if (b != null) r.put("thumb", save(shrink(b, THUMB), "t_" + base, false));
                }
            }
        } catch (IOException | RuntimeException e) {
            r.put("broken", true);
        } finally {
            try {
                m.release();
            } catch (IOException ignored) {}
        }
    }

    private static Bitmap decode(File f, int max, int[] size) throws IOException {
        return decode(ImageDecoder.createSource(f), max, size);
    }

    private static Bitmap decode(ImageDecoder.Source from, int max, int[] size) throws IOException {
        return ImageDecoder.decodeBitmap(from, (d, info, src) -> {
            size[0] = info.getSize().getWidth();
            size[1] = info.getSize().getHeight();
            d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            float k = (float) max / Math.max(size[0], size[1]);
            if (k < 1) d.setTargetSize(Math.max(1, Math.round(size[0] * k)), Math.max(1, Math.round(size[1] * k)));
        });
    }

    private static Bitmap shrink(Bitmap b, int max) {
        float k = (float) max / Math.max(b.getWidth(), b.getHeight());
        if (k >= 1) return b;
        return Bitmap.createScaledBitmap(b, Math.max(1, Math.round(b.getWidth() * k)), Math.max(1, Math.round(b.getHeight() * k)), true);
    }

    private String save(Bitmap b, String base, boolean alpha) throws IOException {
        // PNG keeps the see-through parts of a sticker.
        String name = base + (alpha ? ".png" : ".jpg");
        try (OutputStream out = new FileOutputStream(new File(thumbs, name))) {
            b.compress(alpha ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG, 85, out);
        }
        return name;
    }

    /** The small square for the gallery picker, kept in `dir` so scrolling back is instant. */
    File galleryThumb(Uri uri, File dir) throws IOException {
        dir.mkdirs();
        File f = new File(dir, uri.getLastPathSegment().replaceAll("\\D", "") + ".jpg");
        if (f.exists()) return f;
        Bitmap b = smallPicture(uri);
        // Java refuses a prefix shorter than three letters.
        File tmp = File.createTempFile("thumb", ".tmp", dir);
        try (OutputStream out = new FileOutputStream(tmp)) {
            b.compress(Bitmap.CompressFormat.JPEG, 80, out);
        }
        if (!tmp.renameTo(f)) throw new IOException(Words.t("Tak dapat simpan gambar kecil", "Couldn't save the small picture"));
        return f;
    }

    /** Asks Android first. Some phones answer late or not at all, so then the file itself is read. */
    private Bitmap smallPicture(Uri uri) throws IOException {
        CancellationSignal stop = new CancellationSignal();
        Handler clock = new Handler(Looper.getMainLooper());
        Runnable late = stop::cancel;
        clock.postDelayed(late, 5000);
        try {
            return ctx.getContentResolver().loadThumbnail(uri, new Size(320, 320), stop);
        } catch (IOException | RuntimeException e) {
            return readSmall(uri);
        } finally {
            clock.removeCallbacks(late);
        }
    }

    Bitmap readSmall(Uri uri) throws IOException {
        if (!uri.toString().contains("/video/")) return decode(ImageDecoder.createSource(ctx.getContentResolver(), uri), 320, new int[2]);
        MediaMetadataRetriever m = new MediaMetadataRetriever();
        try {
            m.setDataSource(ctx, uri);
            Bitmap b = m.getScaledFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 320, 320);
            if (b == null) throw new IOException(Words.t("Video tak ada gambar", "The video has no picture"));
            return b;
        } finally {
            m.release();
        }
    }

    void delete(String file) {
        File f = safe(media, file);
        String base = f.getName().replaceAll("\\.[^.]*$", "");
        f.delete();
        for (String p : new String[] { "t_", "v_" }) {
            new File(thumbs, p + base + ".jpg").delete();
            new File(thumbs, p + base + ".png").delete();
        }
    }

    /** Refuses any name that would leave the folder. */
    static File safe(File dir, String name) {
        if (name == null || !name.matches("[A-Za-z0-9_-][A-Za-z0-9._-]*")) throw new IllegalArgumentException(Words.t("Nama fail tak sah", "Invalid file name"));
        return new File(dir, name);
    }

    static String mimeOf(File f) {
        String m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(BackupZip.ext(f.getName()).replace(".", "").toLowerCase(Locale.ROOT));
        return m == null ? "application/octet-stream" : m;
    }

    private static String text(Cursor c, String col) {
        int i = c.getColumnIndex(col);
        return i < 0 || c.isNull(i) ? null : c.getString(i);
    }

    private static long number(Cursor c, String col) {
        int i = c.getColumnIndex(col);
        return i < 0 || c.isNull(i) ? 0 : c.getLong(i);
    }
}
