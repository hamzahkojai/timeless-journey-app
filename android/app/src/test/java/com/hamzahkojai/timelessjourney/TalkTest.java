package com.hamzahkojai.timelessjourney;

import static org.junit.Assert.*;

import java.util.ArrayList;
import java.util.List;
import org.junit.Test;

public class TalkTest {

    private static short[] step(double loud) {
        short[] s = new short[Cutter.STEP];
        for (int i = 0; i < s.length; i++) s[i] = (short) (Math.sin(i / 5.0) * loud * 32767);
        return s;
    }

    private static List<Integer> cut(Cutter c, double loud, int steps) {
        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < steps; i++) {
            float[] p = c.add(step(loud));
            if (p != null) out.add(p.length / Cutter.STEP);
        }
        return out;
    }

    @Test
    public void cutsAtAPauseAndKeepsTheRest() {
        Cutter c = new Cutter();
        assertTrue(cut(c, 0.001, 5).isEmpty());
        assertTrue(cut(c, 0.2, 120).isEmpty());
        assertEquals(List.of(128), cut(c, 0.001, 5));
        assertTrue(cut(c, 0.2, 30).isEmpty());
        assertEquals(32, c.rest().length / Cutter.STEP);
    }

    @Test
    public void neverLongerThanTheModelTakes() {
        Cutter c = new Cutter();
        int all = 0;
        for (int n : cut(c, 0.2, 700)) {
            assertTrue(n <= 280);
            all += n;
        }
        assertEquals("nothing lost", 700, all + c.rest().length / Cutter.STEP);
    }

    @Test
    public void silenceIsNotSpeech() {
        Cutter c = new Cutter();
        assertTrue(cut(c, 0.001, 400).isEmpty());
        assertNull(c.rest());
    }

    @Test
    public void inventedWordsAreLeftOut() {
        assertEquals("", Talk.clean(" [muzik] "));
        assertEquals("", Talk.clean(" So at the same time aku busy gila dengan kerja, tapi memang best lah."));
        assertEquals("Memang best lah.", Talk.clean(" Memang  best lah."));
        assertEquals("Aku pergi pasar tadi.", Talk.clean(" Aku pergi pasar tadi."));
    }
}
