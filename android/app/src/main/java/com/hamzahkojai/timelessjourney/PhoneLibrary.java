package com.hamzahkojai.timelessjourney;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** What the phone already holds: its photos and videos with their albums, and its songs. */
final class PhoneLibrary {

    private static final class Item {

        long id;
        long at;
        long duration;
        long album;
        boolean video;
        boolean liked;

        String uri() {
            return ContentUris.withAppendedId(
                video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                id
            ).toString();
        }
    }

    private final ContentResolver cr;
    /** Newest first. Plain objects, because a phone can hold tens of thousands. */
    private volatile List<Item> all = new ArrayList<>();
    private final Map<Long, String> names = new HashMap<>();
    private String shownAlbum = "all";
    private List<Item> shown = all;

    PhoneLibrary(ContentResolver cr) {
        this.cr = cr;
    }

    private static boolean belongs(Item i, String album) {
        switch (album) {
            case "all":
                return true;
            case "liked":
                return i.liked;
            case "image":
                return !i.video;
            case "video":
                return i.video;
            default:
                return album.equals(Long.toString(i.album));
        }
    }

    /** Reads the list of photos and videos again. */
    synchronized void refresh() {
        boolean likes = Build.VERSION.SDK_INT >= 30;
        List<String> cols = new ArrayList<>(
            List.of(
                MediaStore.MediaColumns._ID,
                MediaStore.Files.FileColumns.MEDIA_TYPE,
                MediaStore.MediaColumns.DATE_TAKEN,
                MediaStore.MediaColumns.DATE_MODIFIED,
                MediaStore.MediaColumns.DURATION,
                MediaStore.MediaColumns.BUCKET_ID,
                MediaStore.MediaColumns.BUCKET_DISPLAY_NAME
            )
        );
        if (likes) cols.add(MediaStore.MediaColumns.IS_FAVORITE);
        List<Item> found = new ArrayList<>();
        names.clear();
        try (
            Cursor c = cr.query(
                MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL),
                cols.toArray(new String[0]),
                MediaStore.Files.FileColumns.MEDIA_TYPE + " IN (1,3)",
                null,
                null
            )
        ) {
            while (c != null && c.moveToNext()) {
                Item i = new Item();
                i.id = c.getLong(0);
                i.video = c.getInt(1) == MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO;
                i.at = c.isNull(2) || c.getLong(2) <= 0 ? c.getLong(3) * 1000 : c.getLong(2);
                i.duration = c.getLong(4);
                i.album = c.getLong(5);
                i.liked = likes && c.getInt(7) == 1;
                if (!names.containsKey(i.album)) names.put(i.album, c.isNull(6) ? "Lain-lain" : c.getString(6));
                found.add(i);
            }
        }
        found.sort((a, b) -> Long.compare(b.at, a.at));
        all = found;
        shownAlbum = "all";
        shown = found;
    }

    /** Each album with its newest picture as the cover. The phone's own groups come first, then the fullest album. */
    synchronized JSArray albums() {
        Map<String, JSObject> out = new HashMap<>();
        List<String> order = new ArrayList<>(List.of("all", "liked", "image", "video"));
        Map<String, Integer> count = new HashMap<>();
        for (Item i : all) {
            for (String key : new String[] { "all", i.liked ? "liked" : null, i.video ? "video" : "image", Long.toString(i.album) }) {
                if (key == null) continue;
                if (count.merge(key, 1, Integer::sum) > 1) continue;
                JSObject o = new JSObject();
                o.put("id", key);
                o.put("cover", i.uri());
                if (!order.contains(key)) {
                    o.put("name", names.get(i.album));
                    order.add(key);
                }
                out.put(key, o);
            }
        }
        List<String> own = new ArrayList<>(order.subList(4, order.size()));
        own.sort((a, b) -> count.get(b) - count.get(a));
        List<String> sorted = new ArrayList<>(order.subList(0, 4));
        sorted.addAll(own);
        JSArray r = new JSArray();
        for (String key : sorted) {
            JSObject o = out.get(key);
            if (o == null) continue;
            o.put("count", count.get(key));
            r.put(o);
        }
        return r;
    }

    int total() {
        return all.size();
    }

    synchronized JSArray page(String album, int from, int count) {
        if (!album.equals(shownAlbum)) {
            List<Item> some = new ArrayList<>();
            for (Item i : all) if (belongs(i, album)) some.add(i);
            shown = some;
            shownAlbum = album;
        }
        JSArray r = new JSArray();
        for (Item i : shown.subList(Math.min(from, shown.size()), Math.min(shown.size(), from + count))) {
            JSObject o = new JSObject();
            o.put("uri", i.uri());
            o.put("kind", i.video ? "video" : "image");
            o.put("at", i.at);
            if (i.video) o.put("duration", i.duration);
            r.put(o);
        }
        return r;
    }

    /** Songs on the phone, newest first. Ringtones and short sounds are left out. */
    JSArray songs() {
        JSArray r = new JSArray();
        String[] cols = {
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.ALBUM,
            MediaStore.Audio.Media.DURATION
        };
        try (
            Cursor c = cr.query(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                cols,
                // A file the phone has not looked into yet has no details, and is kept.
                "(is_music IS NULL OR is_music!=0) AND (duration IS NULL OR duration>=30000)",
                null,
                MediaStore.Audio.Media.DATE_ADDED + " DESC"
            )
        ) {
            while (c != null && c.moveToNext()) {
                JSObject o = new JSObject();
                o.put("uri", ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, c.getLong(0)).toString());
                o.put("title", c.getString(1));
                String artist = c.getString(2);
                if (artist != null && !artist.equals(MediaStore.UNKNOWN_STRING)) o.put("artist", artist);
                if (!c.isNull(3)) o.put("album", c.getString(3));
                if (!c.isNull(4)) o.put("duration", c.getLong(4));
                r.put(o);
            }
        }
        return r;
    }
}
