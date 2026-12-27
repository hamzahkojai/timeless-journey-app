package com.hamzahkojai.timelessjourney;

import static org.junit.Assert.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.Test;

public class OldPhotosTest {

    private static LocalDate day(String s) {
        return LocalDate.parse(s);
    }

    @Test
    public void distanceIgnoresTheYear() {
        assertEquals(0, OldPhotos.distance(day("2019-12-27"), day("2026-12-27")));
        assertEquals(3, OldPhotos.distance(day("2019-12-30"), day("2026-12-27")));
        assertEquals(2, OldPhotos.distance(day("2019-12-31"), day("2026-01-02")));
        assertEquals(1, OldPhotos.distance(day("2020-02-29"), day("2026-02-28")));
        assertEquals(0, OldPhotos.distance(day("2021-02-28"), day("2028-02-29")));
        assertTrue(OldPhotos.distance(day("2019-06-15"), day("2026-12-27")) > 100);
    }

    @Test
    public void theDayInANameIsRead() {
        long at = OldPhotos.named("IMG-20220315-WA0007.jpg");
        assertEquals(day("2022-03-15"), Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault()).toLocalDate());
        assertEquals(0, OldPhotos.named("1000000000.jpg"));
        assertEquals(0, OldPhotos.named("20221399.jpg"));
        assertEquals(0, OldPhotos.named(null));
    }
}
