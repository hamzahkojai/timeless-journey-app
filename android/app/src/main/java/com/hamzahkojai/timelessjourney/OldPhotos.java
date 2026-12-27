package com.hamzahkojai.timelessjourney;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Size;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Photos of this day in earlier years. Those on the phone are looked up each time. Those in Google Photos can only be
 * reached once the writer picks them, so a small copy and the date of each are kept here, outside the journal and its backup.
 */
final class OldPhotos {

    enum Added {
        NEW,
        SAME,
        UNDATED
    }

    private static final int KEPT = 1080;
    /** How long one look may spend on reading dates from photos. The rest is read at the next look. */
    private static final long READING = 5000;
    /** Pictures nobody would call a memory, and what this app put in the gallery itself. */
    private static final Pattern DULL = Pattern.compile("screen.?shot|screen.?rec|sticker|animated gif|timeless journey", Pattern.CASE_INSENSITIVE);
    /** WhatsApp takes the date out of a photo, but leaves the day in its name. */
    private static final Pattern NAMED = Pattern.compile("(?<!\\d)((?:19|20)\\d{2})[-_]?(\\d{2})[-_]?(\\d{2})(?!\\d)");
    private static final DateTimeFormatter EXIF = DateTimeFormatter.ofPattern("yyyy:MM:dd HH:mm:ss");

    private final ContentResolver cr;
    private final File dir;
    private final File list;
    /** Larger pictures of the phone's own photos, made again when they are gone. */
    private final File cache;
    /** Dates that Android didn't know, read from the photos themselves. One line each: id, time of change, date or 0. */
    private final File dates;

    OldPhotos(Context ctx, File root) {
        cr = ctx.getContentResolver();
        dir = new File(root, "throwback");
        list = new File(dir, "list.jsonl");
        cache = new File(ctx.getCacheDir(), "throwback");
        dates = new File(ctx.getNoBackupFilesDir(), "photo-dates.txt");
    }

    // ---------- On the phone ----------

    /** How many days a day is from the nearest time that today came round, in any year. */
    static long distance(LocalDate day, LocalDate today) {
        long best = Long.MAX_VALUE;
        for (int y = day.getYear() - 1; y <= day.getYear() + 1; y++) {
            int d = Math.min(today.getDayOfMonth(), YearMonth.of(y, today.getMonth()).lengthOfMonth());
            best = Math.min(best, Math.abs(ChronoUnit.DAYS.between(LocalDate.of(y, today.getMonth(), d), day)));
        }
        return best;
    }

    /** The noon of the day in a file's name, or 0. */
    static long named(String name) {
        Matcher m = NAMED.matcher(name == null ? "" : name);
        if (!m.find()) return 0;
        try {
            LocalDate d = LocalDate.of(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3)));
            return d.atTime(12, 0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        } catch (RuntimeException e) {
            return 0;
        }
    }

    /** Photos and videos made within `near` days of today's date, in years before this one or late last year. */
    synchronized JSArray onPhone(LocalDate today, int near) throws IOException {
        JSArray r = new JSArray();
        String[] cols = {
            MediaStore.MediaColumns._ID,
            MediaStore.Files.FileColumns.MEDIA_TYPE,
            MediaStore.MediaColumns.DATE_TAKEN,
            MediaStore.MediaColumns.DISPLAY_NAME,
            MediaStore.MediaColumns.DURATION,
            MediaStore.MediaColumns.RELATIVE_PATH,
            MediaStore.MediaColumns.DATE_MODIFIED
        };
        Map<String, Long> read = readDates();
        StringBuilder fresh = new StringBuilder();
        long until = System.currentTimeMillis() + READING;
        ZoneId zone = ZoneId.systemDefault();
        LocalDate recent = today.minusDays(300);
        try (Cursor c = cr.query(MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL), cols, MediaStore.Files.FileColumns.MEDIA_TYPE + " IN (1,3)", null, null)) {
            while (c != null && c.moveToNext()) {
                // Android leaves the date empty for an old photo that was copied from another phone, though the photo itself has it.
                // When a file was last changed says little: moving to a new phone changes it. So without a date, it is left out.
                long at = c.isNull(2) || c.getLong(2) <= 0 ? named(c.getString(3)) : c.getLong(2);
                boolean video = c.getInt(1) == MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO;
                if (at <= 0 && !video) {
                    String key = c.getLong(0) + " " + c.getLong(6);
                    Long known = read.get(key);
                    if (known == null && System.currentTimeMillis() < until) {
                        known = inside(ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, c.getLong(0)));
                        fresh.append(key).append(' ').append(known).append('\n');
                    }
                    at = known == null ? 0 : known;
                }
                if (at <= 0) continue;
                LocalDate day = Instant.ofEpochMilli(at).atZone(zone).toLocalDate();
                if (!day.isBefore(recent) || distance(day, today) > near) continue;
                if (!c.isNull(5) && DULL.matcher(c.getString(5)).find()) continue;
                String uri = ContentUris.withAppendedId(video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, c.getLong(0)).toString();
                JSObject o = new JSObject();
                o.put("id", uri);
                o.put("uri", uri);
                o.put("kind", video ? "video" : "image");
                o.put("at", at);
                if (video) o.put("duration", c.getLong(4));
                r.put(o);
            }
        }
        if (fresh.length() > 0) Files.write(dates.toPath(), fresh.toString().getBytes(StandardCharsets.UTF_8), StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        return r;
    }

    private Map<String, Long> readDates() throws IOException {
        Map<String, Long> r = new HashMap<>();
        if (!dates.exists()) return r;
        for (String s : new String(Files.readAllBytes(dates.toPath()), StandardCharsets.UTF_8).split("\n")) {
            int cut = s.lastIndexOf(' ');
            try {
                if (cut > 0) r.put(s.substring(0, cut), Long.parseLong(s.substring(cut + 1)));
            } catch (NumberFormatException ignored) {
                // A line that was cut off.
            }
        }
        return r;
    }

    /** The date inside a photo, or 0. */
    private long inside(Uri uri) {
        try (InputStream in = cr.openInputStream(uri)) {
            String date = new ExifInterface(in).getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL);
            if (date != null) return LocalDateTime.parse(date, EXIF).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        } catch (IOException | RuntimeException ignored) {
            // It has none, or it can't be read.
        }
        return 0;
    }

    /** A picture of one of the phone's photos, big enough for the whole screen. */
    File picture(MediaFiles files, Uri uri, int max) throws IOException {
        cache.mkdirs();
        File f = new File(cache, idOf(uri) + "_" + max + ".jpg");
        if (f.exists()) return f;
        File[] old = cache.listFiles();
        long limit = System.currentTimeMillis() - 2 * 86_400_000L;
        if (old != null) for (File o : old) if (o.lastModified() < limit) o.delete();
        save(MediaFiles.shrink(files.readSmall(uri, max), max), f, 85);
        return f;
    }

    // ---------- From Google Photos ----------

    /** Keeps a small copy of a photo that was picked, unless it is here already or nobody knows when it was taken. */
    Added add(Uri uri) throws IOException {
        String id = idOf(uri);
        File f = new File(dir, id + ".jpg");
        if (f.exists() && ids().contains(id)) return Added.SAME;
        long at = taken(uri);
        if (at <= 0) return Added.UNDATED;
        dir.mkdirs();
        save(small(uri), f, 80);
        try {
            // So that the photo itself can still be fetched on another day.
            cr.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (RuntimeException ignored) {
            // Then only the small copy is there to keep.
        }
        JSObject o = new JSObject();
        o.put("id", id);
        o.put("uri", uri.toString());
        o.put("file", f.getName());
        o.put("kind", "image");
        o.put("at", at);
        synchronized (this) {
            // One line at a time, so what is done stays done when the app is closed halfway.
            Files.write(list.toPath(), (o + "\n").getBytes(StandardCharsets.UTF_8), StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        }
        return Added.NEW;
    }

    private long taken(Uri uri) {
        try (Cursor c = cr.query(uri, new String[] { MediaStore.MediaColumns.DATE_TAKEN }, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0) && c.getLong(0) > 0) return c.getLong(0);
        } catch (RuntimeException ignored) {
            // The photo may still say it itself.
        }
        return inside(uri);
    }

    /** Asks for a preview first, which saves downloading the whole photo. */
    private Bitmap small(Uri uri) throws IOException {
        Bitmap b = null;
        try {
            b = cr.loadThumbnail(uri, new Size(KEPT, KEPT), null);
        } catch (IOException | RuntimeException ignored) {
            // The photo itself is next.
        }
        if (b == null || Math.max(b.getWidth(), b.getHeight()) < KEPT * 2 / 3) b = MediaFiles.decode(android.graphics.ImageDecoder.createSource(cr, uri), KEPT, new int[2]);
        return MediaFiles.shrink(b, KEPT);
    }

    synchronized JSArray kept() throws IOException {
        JSArray r = new JSArray();
        Set<String> seen = new HashSet<>();
        for (JSONObject o : lines()) if (seen.add(o.optString("id"))) r.put(o);
        return r;
    }

    long size() {
        long n = 0;
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) n += f.length();
        return n;
    }

    private synchronized Set<String> ids() throws IOException {
        Set<String> r = new HashSet<>();
        for (JSONObject o : lines()) r.add(o.optString("id"));
        return r;
    }

    private List<JSONObject> lines() throws IOException {
        List<JSONObject> r = new ArrayList<>();
        if (!list.exists()) return r;
        for (String s : new String(Files.readAllBytes(list.toPath()), StandardCharsets.UTF_8).split("\n")) {
            try {
                if (!s.isEmpty()) r.add(new JSONObject(s));
            } catch (JSONException ignored) {
                // A line that was cut off.
            }
        }
        return r;
    }

    /** Lets go of some of the small copies. The photos in Google Photos stay as they are. */
    synchronized void drop(Set<String> gone) throws IOException {
        StringBuilder left = new StringBuilder();
        for (JSONObject o : lines()) {
            if (!gone.contains(o.optString("id"))) {
                left.append(o).append('\n');
                continue;
            }
            new File(dir, o.optString("id") + ".jpg").delete();
            try {
                cr.releasePersistableUriPermission(Uri.parse(o.optString("uri")), Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (RuntimeException ignored) {
                // It was never given, or has run out.
            }
        }
        File tmp = new File(dir, "list.tmp");
        Files.write(tmp.toPath(), left.toString().getBytes(StandardCharsets.UTF_8));
        if (!tmp.renameTo(list)) throw new IOException(Words.t("Tak dapat simpan", "Couldn't save"));
    }

    /** Android's own photo picker, which also shows Google Photos. Older phones get the list of apps instead. */
    static Intent picker() {
        if (Build.VERSION.SDK_INT >= 33) return new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*").putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, MediaStore.getPickImagesMaxLimit());
        return new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
    }

    // ---------- Files ----------

    private static String idOf(Uri uri) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(uri.toString().getBytes(StandardCharsets.UTF_8));
            StringBuilder s = new StringBuilder("g");
            for (int i = 0; i < 12; i++) s.append(String.format("%02x", h[i]));
            return s.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static void save(Bitmap b, File f, int quality) throws IOException {
        File tmp = File.createTempFile("old", ".tmp", f.getParentFile());
        try (OutputStream out = new FileOutputStream(tmp)) {
            b.compress(Bitmap.CompressFormat.JPEG, quality, out);
        }
        if (!tmp.renameTo(f)) throw new IOException(Words.t("Tak dapat simpan gambar kecil", "Couldn't save the small picture"));
    }
}
