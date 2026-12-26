package com.hamzahkojai.timelessjourney;

import static org.junit.Assert.*;
import static org.junit.Assume.assumeTrue;

import java.io.*;
import java.nio.file.Files;
import java.util.Random;
import org.junit.Test;

public class VoiceFileTest {

    private static final int[] KINDS = { 0, 6, 1, 6 };
    private static final int[] AMOUNTS = { 100, 32 * 70_000, 50_001, 64 };
    private static final int[] GIVEN = { 100, 32 * 70_000 + 90_000, 50_001, 64 };
    private static final int START = 77;

    private static byte[] plan(long total) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        DataOutputStream o = new DataOutputStream(b);
        o.writeInt(START);
        o.writeLong(total);
        o.writeInt(5);
        o.writeBytes("front");
        o.writeInt(KINDS.length);
        for (int i = 0; i < KINDS.length; i++) {
            o.writeInt(3);
            o.writeBytes("h" + i + ":");
            o.writeByte(KINDS[i]);
            o.writeInt(AMOUNTS[i]);
            o.writeInt(GIVEN[i]);
        }
        return b.toByteArray();
    }

    private static final VoiceFile.Watcher QUIET = new VoiceFile.Watcher() {
        public void at(long done, long total) {}

        public void check() {}
    };

    @Test
    public void goesOnWhereItStopped() throws Exception {
        int n = 0;
        for (int a : GIVEN) n += a * 2;
        byte[] data = new byte[START + n];
        Random r = new Random(4);
        r.nextBytes(data);
        for (int i = START + 1; i < data.length; i += 2) data[i] = (byte) (0x3c | (data[i] & 0x81)); // Ordinary small numbers.
        VoiceFile v = new VoiceFile(new ByteArrayInputStream(plan(data.length)));
        File dir = Files.createTempDirectory("voice").toFile();
        File whole = new File(dir, "whole"), pieces = new File(dir, "pieces");
        v.fetch(at -> new ByteArrayInputStream(data, (int) at, data.length - (int) at), whole, QUIET);
        assertEquals(5 + 12 + 400 + 70_000 * 22 + 100_002 + 44, whole.length());
        int tries = 0;
        for (boolean done = false; !done; tries++) {
            assertTrue(tries < 100);
            long before = VoiceFile.done(pieces);
            try {
                // The line gives out after some odd number of bytes.
                v.fetch(at -> new ByteArrayInputStream(data, (int) at, Math.min(300_001 + r.nextInt(400_000), data.length - (int) at)), pieces, QUIET);
                done = true;
            } catch (IOException e) {
                assertEquals("cut off", e.getMessage());
                assertTrue(VoiceFile.done(pieces) > before);
            }
        }
        assertTrue(tries > 5);
        assertArrayEquals(Files.readAllBytes(whole.toPath()), Files.readAllBytes(pieces.toPath()));

        File to = new File(dir, "to");
        String sum = VoiceFile.sha256(whole);
        VoiceFile.finish(pieces, to, sum);
        assertTrue(to.exists() && !pieces.exists());
        assertEquals(0, VoiceFile.done(pieces));
        assertThrows(VoiceFile.Broken.class, () -> VoiceFile.finish(whole, to, "00"));
        assertFalse(whole.exists());
    }

    @Test
    public void halvesRoundToEven() {
        assertEquals(0x3c00, VoiceFile.half(1f));
        assertEquals(0x3c00, VoiceFile.half(1f + 0x1p-11f));
        assertEquals(0x3c02, VoiceFile.half(1f + 3 * 0x1p-11f));
        assertEquals(0x0001, VoiceFile.half(0x1p-24f));
        assertEquals(0x0000, VoiceFile.half(0x1p-25f));
        assertEquals(0x8000, VoiceFile.half(-0f));
        for (int h = 0; h < 0x7c00; h++) assertEquals(h, VoiceFile.half(VoiceFile.wide(h)));
    }

    /** Only where the two big files are: TALK_SOURCE is the published model, and the result must be the one that was tried out. */
    @Test
    public void makesTheVeryModelThatWasTried() throws Exception {
        String source = System.getenv("TALK_SOURCE");
        assumeTrue(source != null);
        VoiceFile v = new VoiceFile(new FileInputStream("src/main/assets/talk/plan.bin"));
        File part = File.createTempFile("voice", ".part");
        part.delete();
        v.fetch(at -> { InputStream in = new FileInputStream(source); in.skip(at); return in; }, part, QUIET);
        assertEquals(Talk.SUM, VoiceFile.sha256(part));
        VoiceFile.forget(part);
    }
}
