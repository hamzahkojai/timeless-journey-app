package com.hamzahkojai.timelessjourney;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** One address on the web, read for the title and picture of a saved link. */
final class WebPage {

    private static final int HEAD = 700_000;
    private static final int PICTURE = 12_000_000;
    private static final Pattern CHARSET = Pattern.compile("charset=[\"']?([A-Za-z0-9_-]+)", Pattern.CASE_INSENSITIVE);

    /** Where the address ended up, after every redirect. */
    final String url;
    private final HttpURLConnection c;

    private WebPage(String url, HttpURLConnection c) {
        this.url = url;
        this.c = c;
    }

    /** `from` is the page a picture is on: some sites give their pictures only to visitors of their own pages. Null reads a page. */
    static WebPage open(String address, String agent, String from) throws IOException {
        URL at = new URL(secure(address));
        for (int hop = 0; hop < 8; hop++) {
            HttpURLConnection c = (HttpURLConnection) at.openConnection();
            // Followed by hand: Java stops where a redirect changes between http and https.
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(12_000);
            c.setReadTimeout(12_000);
            c.setRequestProperty("User-Agent", agent);
            c.setRequestProperty("Accept-Language", "ms,en;q=0.8");
            c.setRequestProperty("Accept", from == null ? "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8" : "image/webp,image/png,image/jpeg,image/*;q=0.8,*/*;q=0.5");
            if (from != null && from.startsWith("https://")) c.setRequestProperty("Referer", from);
            int code = c.getResponseCode();
            String next = c.getHeaderField("Location");
            if (code >= 300 && code < 400 && next != null) {
                c.disconnect();
                at = new URL(secure(new URL(at, next).toString()));
                continue;
            }
            if (code != 200) {
                c.disconnect();
                throw new IOException(Words.t("Laman menjawab ", "The site answered ") + code);
            }
            return new WebPage(at.toString(), c);
        }
        throw new IOException(Words.t("Link ni berpusing-pusing.", "This link goes round in circles."));
    }

    /** Android blocks plain http, and nearly every site answers on https too. */
    static String secure(String address) throws IOException {
        String low = address.toLowerCase(Locale.ROOT);
        if (low.startsWith("https://")) return address;
        if (low.startsWith("http://")) return "https://" + address.substring(7);
        throw new IOException(Words.t("Bukan alamat web.", "That's not a web address."));
    }

    String text() throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[1 << 15];
        try (InputStream in = c.getInputStream()) {
            int n;
            while (out.size() < HEAD && (n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
        String type = c.getContentType() == null ? "" : c.getContentType();
        Matcher m = CHARSET.matcher(type);
        if (!m.find()) m = CHARSET.matcher(new String(out.toByteArray(), 0, Math.min(out.size(), 2000), StandardCharsets.ISO_8859_1));
        Charset set = StandardCharsets.UTF_8;
        try {
            if (m.find(0)) set = Charset.forName(m.group(1));
        } catch (IllegalArgumentException ignored) {}
        return new String(out.toByteArray(), set);
    }

    /** The kind of picture in a file, by its first bytes: what sites say about it is often wrong. */
    static String imageExt(File f) throws IOException {
        byte[] b = new byte[12];
        try (InputStream in = new FileInputStream(f)) {
            for (int n = 0, k; n < b.length && (k = in.read(b, n, b.length - n)) > 0; ) n += k;
        }
        String t = new String(b, StandardCharsets.ISO_8859_1);
        if (t.startsWith("\u00ff\u00d8\u00ff")) return ".jpg";
        if (t.startsWith("\u0089PNG")) return ".png";
        if (t.startsWith("GIF8")) return ".gif";
        if (t.startsWith("RIFF") && t.startsWith("WEBP", 8)) return ".webp";
        if (t.startsWith("ftypavif", 4)) return ".avif";
        return null;
    }

    void saveTo(File f) throws IOException {
        byte[] buf = new byte[1 << 16];
        long done = 0;
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(f)) {
            int n;
            while ((n = in.read(buf)) > 0) {
                done += n;
                if (done > PICTURE) throw new IOException(Words.t("Gambar terlalu besar.", "The picture is too big."));
                out.write(buf, 0, n);
            }
        }
    }

    void close() {
        c.disconnect();
    }
}
