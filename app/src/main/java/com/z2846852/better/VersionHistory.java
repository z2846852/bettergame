package com.z2846852.better;

import android.content.Context;
import android.content.SharedPreferences;

/** These are locally observed installs, not the remote release advertised by GitHub. */
final class VersionHistory {
    private VersionHistory() {}

    static synchronized String label(Context context) {
        SharedPreferences preferences = context.getSharedPreferences("game-update", Context.MODE_PRIVATE);
        String current = BuildConfig.VERSION_NAME;
        String observed = preferences.getString("observed_version", null);
        String previous = preferences.getString("previous_version", null);
        if (!current.equals(observed)) {
            previous = observed;
            preferences.edit().putString("previous_version", previous)
                    .putString("observed_version", current).apply();
        }
        return display(previous, current);
    }

    static String display(String previous, String current) {
        return "上次 " + (previous == null || previous.isEmpty() ? "—" : previous) + " · 当前 " + current;
    }
}
