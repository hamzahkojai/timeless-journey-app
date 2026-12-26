package com.hamzahkojai.timelessjourney;

import java.util.Arrays;

/** Cuts speech into pieces at the pauses, so words appear while someone is still talking and no word is cut in half. */
class Cutter {

    static final int RATE = 16000;
    /** A tenth of a second. */
    static final int STEP = RATE / 10;
    private static final int LONG_ENOUGH = 100;
    private static final int TOO_LONG = 280;
    private static final int PAUSE = 5;

    private final float[] sound = new float[(TOO_LONG + 1) * STEP];
    private final float[] loud = new float[TOO_LONG + 1];
    private int steps = 0;
    private int quiet = 0;
    private float floor = 0.01f;

    static float loudness(short[] s) {
        double sum = 0;
        for (short v : s) sum += (double) v * v;
        return (float) (Math.sqrt(sum / s.length) / 32768);
    }

    /** Takes one step of sound, and gives back a finished piece when there is one. */
    float[] add(short[] step) {
        float l = loudness(step);
        for (int i = 0; i < STEP; i++) sound[steps * STEP + i] = step[i] / 32768f;
        loud[steps++] = l;
        floor = l < floor ? Math.max(l, 0.0005f) : Math.min(floor * 1.005f, 0.02f);
        quiet = l < Math.max(0.006f, 2.5f * floor) ? quiet + 1 : 0;
        if (steps >= LONG_ENOUGH && quiet >= PAUSE) return take(steps - PAUSE / 2);
        if (steps < TOO_LONG) return null;
        // No pause at all: the quietest moment of the last five seconds is the best there is.
        int best = steps - 50;
        for (int i = best; i < steps; i++) if (loud[i] < loud[best]) best = i;
        return take(best);
    }

    /** What is left at the end. */
    float[] rest() {
        return steps == 0 ? null : take(steps);
    }

    private float[] take(int n) {
        // Silence makes the model invent words, so a piece with no voice in it is dropped.
        int voiced = 0;
        for (int i = 0; i < n; i++) if (loud[i] > Math.max(0.008f, 3 * floor)) voiced++;
        float[] piece = voiced >= 3 ? Arrays.copyOf(sound, n * STEP) : null;
        System.arraycopy(sound, n * STEP, sound, 0, (steps - n) * STEP);
        System.arraycopy(loud, n, loud, 0, steps - n);
        steps -= n;
        return piece;
    }
}
