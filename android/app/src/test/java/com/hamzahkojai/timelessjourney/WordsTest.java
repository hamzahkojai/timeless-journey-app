package com.hamzahkojai.timelessjourney;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class WordsTest {

    @Test
    public void onlyANewInstallFollowsThePhone() {
        assertEquals("ms", Words.first(true, "en"));
        assertEquals("ms", Words.first(false, "ms"));
        assertEquals("en", Words.first(false, "en"));
        assertEquals("en", Words.first(false, "zh"));
    }
}
