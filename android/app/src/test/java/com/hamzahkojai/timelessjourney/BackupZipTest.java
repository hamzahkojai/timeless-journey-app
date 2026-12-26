package com.hamzahkojai.timelessjourney;

import static org.junit.Assert.*;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.List;
import java.util.Random;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class BackupZipTest {

    @Rule
    public TemporaryFolder tmp = new TemporaryFolder();

    private static void put(File f, byte[] b) throws IOException {
        f.getParentFile().mkdirs();
        Files.write(f.toPath(), b);
    }

    @Test
    public void everythingComesBackAsItWas() throws IOException {
        File root = tmp.newFolder("journal");
        byte[] video = new byte[3_000_000];
        new Random(1).nextBytes(video);
        byte[] entry = "{\"text\":\"Selamat pagi 🌞\"}".getBytes(StandardCharsets.UTF_8);
        put(new File(root, "data/entries/a.json"), entry);
        put(new File(root, "media/v.mp4"), video);
        put(new File(root, "media/half.mp4.tmp"), video);
        put(new File(root, "thumbs/t_v.jpg"), video);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        int written = BackupZip.write(root, "{}", out, (d, t) -> {});
        assertEquals(3, written);
        assertEquals(written, BackupZip.verify(new ByteArrayInputStream(out.toByteArray()), (d, t) -> {}));

        File dir = tmp.newFolder("staging");
        List<BackupZip.Staged> all = BackupZip.extract(new ByteArrayInputStream(out.toByteArray()), dir, (d, t) -> {});
        assertEquals(3, all.size());
        for (BackupZip.Staged s : all) {
            byte[] got = Files.readAllBytes(new File(dir, s.id).toPath());
            if (s.name.equals("media/v.mp4")) assertArrayEquals(video, got);
            if (s.name.equals("data/entries/a.json")) assertArrayEquals(entry, got);
        }
    }

    @Test
    public void aDamagedBackupIsNoticed() throws IOException {
        File root = tmp.newFolder("journal");
        put(new File(root, "media/v.mp4"), new byte[500_000]);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        BackupZip.write(root, "{}", out, (d, t) -> {});
        byte[] cut = Arrays.copyOf(out.toByteArray(), 200_000);
        assertThrows(IOException.class, () -> BackupZip.verify(new ByteArrayInputStream(cut), (d, t) -> {}));
    }

    @Test
    public void aNameInsideTheZipCannotChooseAPath() throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            zip.putNextEntry(new ZipEntry("../../evil.jpg"));
            zip.write(1);
        }
        File dir = tmp.newFolder("staging");
        List<BackupZip.Staged> all = BackupZip.extract(new ByteArrayInputStream(out.toByteArray()), dir, (d, t) -> {});
        assertEquals("s0.jpg", all.get(0).id);
        assertFalse(new File(tmp.getRoot().getParentFile(), "evil.jpg").exists());
    }

    @Test
    public void aFileThatIsNotAZipIsRefused() {
        assertThrows(IOException.class, () -> BackupZip.extract(new ByteArrayInputStream("hello".getBytes()), tmp.newFolder(), (d, t) -> {}));
    }
}
