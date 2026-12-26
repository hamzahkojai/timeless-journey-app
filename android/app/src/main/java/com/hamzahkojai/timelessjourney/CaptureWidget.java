package com.hamzahkojai.timelessjourney;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** Two halves on the home screen: one opens the camera, the other a blank page. */
public class CaptureWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        m.updateAppWidget(ids, view(ctx));
    }

    static void draw(Context ctx) {
        AppWidgetManager.getInstance(ctx).updateAppWidget(new ComponentName(ctx, CaptureWidget.class), view(ctx));
    }

    static RemoteViews view(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_capture);
        Context in = Words.in(ctx);
        v.setTextViewText(R.id.snap_name, in.getString(R.string.snap_catch));
        v.setTextViewText(R.id.snap_text, in.getString(R.string.snap_catch_ask));
        v.setTextViewText(R.id.write_name, in.getString(R.string.snap_write));
        v.setTextViewText(R.id.write_text, in.getString(R.string.snap_write_ask));
        Intent snap = new Intent(ctx, CaptureActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Intent write = new Intent(ctx, MainActivity.class).setAction("write");
        v.setOnClickPendingIntent(R.id.snap, PendingIntent.getActivity(ctx, 20, snap, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        v.setOnClickPendingIntent(R.id.write, PendingIntent.getActivity(ctx, 21, write, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }
}
