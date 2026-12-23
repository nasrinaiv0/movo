package com.nasrinai.movo;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.widget.ArrayAdapter;
import android.widget.ListView;

/** Launcher configuration is public. Only show fixed titles, no saved choices, amounts or owner. */
public final class WidgetChooserActivity extends Activity {
    private int id;
    private boolean valid() {
        if (id <= 0 || !WidgetSnapshot.unlocked(this)) return false;
        AppWidgetProviderInfo info = AppWidgetManager.getInstance(this).getAppWidgetInfo(id);
        return info != null && new ComponentName(this, MovoWidgetProvider.class).equals(info.provider);
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        setResult(RESULT_CANCELED);
        id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (!AppWidgetManager.ACTION_APPWIDGET_CONFIGURE.equals(getIntent().getAction()) || !valid()) {
            finish(); return;
        }
        setTitle(R.string.widget_gallery);
        ListView list = new ListView(this);
        list.setFilterTouchesWhenObscured(true);
        String[] titles = getResources().getStringArray(R.array.companion_titles);
        list.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, titles));
        list.setOnItemClickListener((parent, view, index, row) -> {
            if (!valid() || index < 0 || index >= WidgetCard.KEYS.size()) { finish(); return; }
            getSharedPreferences(MovoWidgetProvider.CONFIG, MODE_PRIVATE).edit()
                .putString(Integer.toString(id), WidgetCard.KEYS.get(index)).apply();
            MovoWidgetProvider.request(getApplicationContext());
            setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
            finish();
        });
        setContentView(list);
    }
}
