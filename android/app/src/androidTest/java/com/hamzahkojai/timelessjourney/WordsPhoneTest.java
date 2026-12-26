package com.hamzahkojai.timelessjourney;

import static org.junit.Assert.assertEquals;

import android.content.Context;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.After;
import org.junit.Test;

/** The language chosen in the app reaches the parts that are drawn outside of it, whatever the phone speaks. */
public class WordsPhoneTest {

    private final Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext().getApplicationContext();
    private final String before = Words.lang();

    @After
    public void putBack() {
        Words.set(ctx, before);
    }

    @Test
    public void widgetsSpeakTheChosenLanguage() {
        for (String[] w : new String[][] { { "en", "Write", "Today's question" }, { "ms", "Tulis", "Soalan hari ini" }, { "en", "Write", "Today's question" } }) {
            Words.set(ctx, w[0]);
            Words.load(ctx);
            assertEquals(w[1], text(CaptureWidget.view(ctx).apply(ctx, new FrameLayout(ctx)), R.id.write_name));
            assertEquals(w[2], text(MemoryWidget.view(ctx, false).apply(ctx, new FrameLayout(ctx)), R.id.ask_name));
            assertEquals(w[1], Words.in(ctx).getString(R.string.snap_write));
        }
    }

    private static String text(View v, int id) {
        return ((TextView) v.findViewById(id)).getText().toString();
    }
}
