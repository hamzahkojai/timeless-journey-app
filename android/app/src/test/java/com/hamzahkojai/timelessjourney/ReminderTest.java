package com.hamzahkojai.timelessjourney;

import static org.junit.Assert.assertEquals;

import java.util.Calendar;
import java.util.GregorianCalendar;
import org.junit.Test;

public class ReminderTest {

    private static final String TIMES = "540,780,1020,1260,60,300";

    private static void check(String times, int day, int hour, int minute, int toDay, int toHour) {
        Calendar now = new GregorianCalendar(2026, Calendar.DECEMBER, day, hour, minute, 0);
        assertEquals(new GregorianCalendar(2026, Calendar.DECEMBER, toDay, toHour, 0, 0).getTimeInMillis(), ReminderReceiver.next(times, now));
    }

    @Test
    public void nextTime() {
        check(TIMES, 25, 8, 59, 25, 9);
        check(TIMES, 25, 9, 0, 25, 13);
        check(TIMES, 25, 13, 7, 25, 17);
        check(TIMES, 25, 21, 0, 26, 1);
        check(TIMES, 26, 1, 0, 26, 5);
        check("1260", 25, 21, 0, 26, 21);
        check("1260", 25, 20, 0, 25, 21);
    }
}
