package com.hamzahkojai.timelessjourney;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/**
 * Brings in the speech model. The makers publish it three times larger than the phone needs, so each piece is packed
 * as it arrives and only the small form is ever stored. A download that stops goes on later from where it was.
 */
class VoiceFile {

    /** Opens the download at some byte. */
    interface Source {
        InputStream from(long at) throws IOException;
    }

    interface Watcher {
        void at(long done, long total);

        /** Asked now and then. Throwing ends the download, and what came in so far is kept. */
        void check() throws IOException;
    }

    /** The finished file isn't what it should be, so it is thrown away. */
    static class Broken extends IOException {

        Broken() {
            super("broken");
        }
    }

    /** How many weights are packed at a time. They are packed in blocks of 32, so it must divide by that. */
    private static final int STEP = 1 << 15;
    private static final long SAVE = 4 << 20;
    private static final int FULL = 0, HALF = 1, SMALL = 6;

    private final int start;
    final long total;
    private final byte[] front;
    private final byte[][] heads;
    private final int[] kinds;
    private final int[] amounts;
    /** How many there are in the download. Any past the amount are left out. */
    private final int[] given;

    /** The plan has everything that isn't in the download, and says what comes in which order. See tools/speech. */
    VoiceFile(InputStream plan) throws IOException {
        DataInputStream in = new DataInputStream(new BufferedInputStream(plan));
        start = in.readInt();
        total = in.readLong();
        in.readFully(front = new byte[in.readInt()]);
        int n = in.readInt();
        heads = new byte[n][];
        kinds = new int[n];
        amounts = new int[n];
        given = new int[n];
        for (int i = 0; i < n; i++) {
            in.readFully(heads[i] = new byte[in.readInt()]);
            kinds[i] = in.readByte();
            amounts[i] = in.readInt();
            given[i] = in.readInt();
        }
    }

    private static long size(int kind, long amount) {
        return kind == FULL ? amount * 4 : kind == HALF ? amount * 2 : (amount / 32) * 22;
    }

    private static File note(File part) {
        return new File(part.getPath() + ".at");
    }

    /** How much of the download is behind us, in bytes. */
    static long done(File part) {
        try {
            return part.exists() ? Long.parseLong(new String(Files.readAllBytes(note(part).toPath()), StandardCharsets.US_ASCII)) : 0;
        } catch (IOException | NumberFormatException e) {
            return 0;
        }
    }

    static void forget(File part) {
        part.delete();
        note(part).delete();
    }

    private static void save(RandomAccessFile out, File part, long at) throws IOException {
        // In this order, so the note never promises more than there is.
        out.getFD().sync();
        File tmp = new File(note(part).getPath() + ".tmp");
        Files.write(tmp.toPath(), String.valueOf(at).getBytes(StandardCharsets.US_ASCII));
        if (!tmp.renameTo(note(part))) throw new IOException("rename");
    }

    /** Runs until the file is whole. If the line drops it throws, and can be called again. */
    void fetch(Source source, File part, Watcher watcher) throws IOException {
        long from = done(part);
        byte[] raw = new byte[STEP * 2];
        ByteBuffer packed = ByteBuffer.allocate(STEP * 4).order(ByteOrder.LITTLE_ENDIAN);
        float[] x = new float[32];
        try (RandomAccessFile out = new RandomAccessFile(part, "rw")) {
            InputStream in = null;
            // Where each weight begins, in the download and in the file.
            long there = start, here = front.length;
            long at = from, saved = from;
            try {
                if (from == 0) {
                    out.setLength(0);
                    out.write(front);
                }
                for (int i = 0; i < heads.length; i++) {
                    int amount = amounts[i], kind = kinds[i];
                    long end = there + given[i] * 2L;
                    here += heads[i].length;
                    if (at < end) {
                        if (at <= there) {
                            out.seek(here - heads[i].length);
                            out.write(heads[i]);
                            at = there;
                        }
                        if (in == null) in = new BufferedInputStream(source.from(at), 1 << 16);
                        int have = (int) Math.min(amount, (at - there) / 2);
                        out.seek(here + size(kind, have));
                        while (have < amount) {
                            int n = Math.min(STEP, amount - have);
                            fill(in, raw, n * 2);
                            packed.clear();
                            pack(raw, n, kind, packed, x);
                            out.write(packed.array(), 0, packed.position());
                            have += n;
                            at += n * 2L;
                            watcher.at(at, total);
                            watcher.check();
                            if (at - saved >= SAVE) {
                                save(out, part, at);
                                saved = at;
                            }
                        }
                        for (int n; at < end; at += n) fill(in, raw, n = (int) Math.min(raw.length, end - at));
                    }
                    there = end;
                    here += size(kind, amount);
                }
                out.setLength(here);
            } finally {
                if (at > saved) save(out, part, at);
                if (in != null) in.close();
            }
        }
    }

    private static void fill(InputStream in, byte[] to, int n) throws IOException {
        for (int got = 0, k; got < n; got += k) if ((k = in.read(to, got, n - got)) < 0) throw new IOException("cut off");
    }

    /** The weights come as the upper half of a float. */
    private static void pack(byte[] raw, int n, int kind, ByteBuffer out, float[] x) {
        if (kind == SMALL) {
            for (int i = 0; i < n; i += 32) {
                // By way of a half float, as the original was made, so that the result is the same to the last bit.
                for (int j = 0; j < 32; j++) x[j] = wide(half(weight(raw, i + j)));
                block(x, out);
            }
            return;
        }
        for (int i = 0; i < n; i++) {
            if (kind == FULL) out.putFloat(weight(raw, i));
            else out.putShort((short) half(weight(raw, i)));
        }
    }

    private static float weight(byte[] raw, int i) {
        return Float.intBitsToFloat(((raw[2 * i + 1] & 255) << 24) | ((raw[2 * i] & 255) << 16));
    }

    /** 32 weights in 22 bytes: one scale, and five bits for each. This is ggml's q5_0. */
    static void block(float[] x, ByteBuffer out) {
        float most = 0, max = 0;
        for (float v : x) {
            if (most < Math.abs(v)) {
                most = Math.abs(v);
                max = v;
            }
        }
        float d = max / -16;
        float id = d != 0 ? 1 / d : 0;
        int high = 0;
        out.putShort((short) half(d));
        int at = out.position();
        out.position(at + 4);
        for (int j = 0; j < 16; j++) {
            int a = Math.min(31, (byte) (x[j] * id + 16.5f));
            int b = Math.min(31, (byte) (x[16 + j] * id + 16.5f));
            out.put((byte) ((a & 15) | ((b & 15) << 4)));
            high |= ((a >> 4) & 1) << j;
            high |= ((b >> 4) & 1) << (j + 16);
        }
        out.putInt(at, high);
    }

    /** A float in 16 bits, rounded to the nearest, and to the even one of two that are as near. */
    static int half(float f) {
        int b = Float.floatToRawIntBits(f);
        int sign = (b >>> 16) & 0x8000, e = (b >>> 23) & 255, m = b & 0x7fffff;
        if (e == 255) return sign | 0x7c00 | (m != 0 ? 0x200 : 0);
        int to = e - 112;
        if (to >= 31) return sign | 0x7c00;
        int drop = 13;
        if (to <= 0) {
            if (to < -10) return sign;
            m |= 0x800000;
            drop = 14 - to;
            to = 0;
        }
        int r = (to << 10) | (m >>> drop);
        int rest = m & ((1 << drop) - 1), middle = 1 << (drop - 1);
        // Rounding up may carry into the exponent, which is then right as well.
        if (rest > middle || (rest == middle && (r & 1) == 1)) r++;
        return sign | r;
    }

    static float wide(int h) {
        int e = (h >> 10) & 31, m = h & 1023;
        float v = e == 0 ? m * 0x1p-24f : e == 31 ? (m == 0 ? Float.POSITIVE_INFINITY : Float.NaN) : Float.intBitsToFloat(((e + 112) << 23) | (m << 13));
        return (h & 0x8000) != 0 ? -v : v;
    }

    static String sha256(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            byte[] b = new byte[1 << 18];
            for (int n; (n = in.read(b)) > 0; ) d.update(b, 0, n);
            StringBuilder s = new StringBuilder();
            for (byte v : d.digest()) s.append(String.format("%02x", v));
            return s.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }

    /** Puts the whole file where it belongs, once it is proven to be right. */
    static void finish(File part, File to, String sum) throws IOException {
        if (!sha256(part).equals(sum)) {
            forget(part);
            throw new Broken();
        }
        if (!part.renameTo(to)) throw new IOException("rename");
        forget(part);
    }
}
