package com.hamzahkojai.timelessjourney;

import android.app.Application;

public class Journal extends Application {

    @Override
    public void onCreate() {
        super.onCreate();
        Words.load(this);
    }
}
