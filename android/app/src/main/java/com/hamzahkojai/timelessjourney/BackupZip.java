package com.hamzahkojai.timelessjourney;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;
import java.util.zip.Deflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/** Streams backups in and out, so the size of a journal is limited by storage and not by memory. */
final class BackupZip {

    interface Progress {
        void at(long done, long total);
    }

    static final class Staged {

        final String name;
        final String id;
        final long size;

        Staged(String name, String id, long size) {
            this.name = name;
            this.id = id;
            this.size = size;
        }
    }

    private BackupZip() {}

    /** Writes manifest.json, data/** and media/**. Returns the number of files written. */
    static int write(File root, String manifest, OutputStream out, Progress progress) throws IOException {
        List<File> files = new ArrayList<>();
        collect(new File(root, "data"), files);
        collect(new File(root, "media"), files);
        long total = 0;
        for (File f : files) total += f.length();
        long done = 0;
        int count = 1;
        int prefix = root.getAbsolutePath().length() + 1;
        try (ZipOutputStream zip = new ZipOutputStream(new BufferedOutputStream(out, 1 << 16))) {
            zip.putNextEntry(new ZipEntry("manifest.json"));
            zip.write(manifest.getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            byte[] buf = new byte[1 << 16];
            for (File f : files) {
                String name = f.getAbsolutePath().substring(prefix).replace(File.separatorChar, '/');
                // Photos and videos are already compressed.
                InputStream in;
                try {
                    in = new FileInputStream(f);
                } catch (FileNotFoundException e) {
                    // Removed from the journal since the list was made.
                    continue;
                }
                zip.setLevel(name.startsWith("media/") ? Deflater.NO_COMPRESSION : Deflater.DEFAULT_COMPRESSION);
                ZipEntry e = new ZipEntry(name);
                e.setTime(f.lastModified());
                zip.putNextEntry(e);
                try (in) {
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        zip.write(buf, 0, n);
                        done += n;
                        progress.at(done, total);
                    }
                }
                zip.closeEntry();
                count++;
            }
        }
        return count;
    }

    /** Reads a backup to the end. The stream checks every CRC; returns the number of files. */
    static int verify(InputStream in, Progress progress) throws IOException {
        int count = 0;
        long done = 0;
        byte[] buf = new byte[1 << 16];
        try (ZipInputStream zip = new ZipInputStream(new BufferedInputStream(in, 1 << 16))) {
            while (zip.getNextEntry() != null) {
                int n;
                while ((n = zip.read(buf)) > 0) {
                    done += n;
                    progress.at(done, 0);
                }
                count++;
            }
        }
        return count;
    }

    /** Unpacks into dir under generated names, so a name inside the ZIP can never choose a path. */
    static List<Staged> extract(InputStream in, File dir, Progress progress) throws IOException {
        List<Staged> out = new ArrayList<>();
        long done = 0;
        try (ZipInputStream zip = new ZipInputStream(new BufferedInputStream(in, 1 << 16))) {
            ZipEntry e;
            while ((e = zip.getNextEntry()) != null) {
                if (e.isDirectory()) continue;
                done = stage(e.getName(), zip, dir, out, done, progress);
            }
        }
        if (out.isEmpty()) throw new IOException(Words.t("Fail ini bukan ZIP, atau ia kosong.", "This file isn't a ZIP, or it's empty."));
        return out;
    }

    /** For ZIP files that can't be read front to back. */
    static List<Staged> extract(File file, File dir, Progress progress) throws IOException {
        List<Staged> out = new ArrayList<>();
        long done = 0;
        try (ZipFile zip = new ZipFile(file)) {
            Enumeration<? extends ZipEntry> all = zip.entries();
            while (all.hasMoreElements()) {
                ZipEntry e = all.nextElement();
                if (e.isDirectory()) continue;
                try (InputStream in = zip.getInputStream(e)) {
                    done = stage(e.getName(), in, dir, out, done, progress);
                }
            }
        }
        if (out.isEmpty()) throw new IOException(Words.t("Fail ZIP ini kosong.", "This ZIP file is empty."));
        return out;
    }

    private static long stage(String name, InputStream in, File dir, List<Staged> out, long done, Progress progress) throws IOException {
        String id = "s" + out.size() + ext(name);
        File target = new File(dir, id);
        long size = 0;
        byte[] buf = new byte[1 << 16];
        try (OutputStream os = new FileOutputStream(target)) {
            int n;
            while ((n = in.read(buf)) > 0) {
                os.write(buf, 0, n);
                size += n;
                progress.at(done + size, 0);
            }
        }
        out.add(new Staged(name, id, size));
        return done + size;
    }

    static String ext(String name) {
        int dot = name.lastIndexOf('.');
        if (dot < 0 || dot < name.lastIndexOf('/')) return "";
        String e = name.substring(dot + 1).toLowerCase(Locale.ROOT);
        return e.matches("[a-z0-9]{1,8}") ? "." + e : "";
    }

    static void deleteTree(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
    }

    private static void collect(File dir, List<File> into) {
        File[] kids = dir.listFiles();
        if (kids == null) return;
        Arrays.sort(kids);
        for (File k : kids) {
            if (k.isDirectory()) collect(k, into);
            else if (!k.getName().endsWith(".tmp")) into.add(k);
        }
    }
}
