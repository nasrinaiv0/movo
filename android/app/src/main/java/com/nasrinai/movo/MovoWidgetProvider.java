package com.nasrinai.movo;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.TextPaint;
import android.text.format.DateFormat;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.io.IOException;
import java.util.Date;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** A configurable Home Screen widget. Reads a local projection only. Never starts a network job. */
public final class MovoWidgetProvider extends AppWidgetProvider {
    static final ExecutorService IO = Executors.newSingleThreadExecutor();
    static final String CONFIG = "movo.widget.types";
    private static final String EXPIRE = "com.nasrinai.movo.EXPIRE_WIDGETS";
    private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;

    @Override public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (EXPIRE.equals(action) || AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(action) ||
            AppWidgetManager.ACTION_APPWIDGET_OPTIONS_CHANGED.equals(action)) {
            PendingResult pending = goAsync();
            Context app = context.getApplicationContext();
            IO.execute(() -> {
                try { reload(app); } finally { pending.finish(); }
            });
            return;
        }
        super.onReceive(context, intent);
    }

    @Override public void onDeleted(Context context, int[] ids) {
        SharedPreferences.Editor settings = context.getSharedPreferences(CONFIG, Context.MODE_PRIVATE).edit();
        for (int id : ids) settings.remove(Integer.toString(id));
        settings.apply();
    }

    @Override public void onDisabled(Context context) {
        schedule(context, 0);
    }

    static void request(Context context) {
        IO.execute(() -> reload(context));
    }

    static void reload(Context context) {
        render(context, WidgetSnapshot.load(context));
    }

    static void erase(Context context) throws IOException {
        try { WidgetSnapshot.clear(context); }
        finally { render(context, null); }
    }

    private static void schedule(Context context, long when) {
        AlarmManager alarm = context.getSystemService(AlarmManager.class);
        if (alarm == null) return;
        PendingIntent action = PendingIntent.getBroadcast(context, 0,
            new Intent(context, MovoWidgetProvider.class).setAction(EXPIRE), FLAGS);
        // Android may coalesce or delay launcher updates. Never request an exact alarm or wake the device.
        if (when <= 0) alarm.cancel(action);
        else alarm.set(AlarmManager.RTC, when, action);
    }

    private static void render(Context context, WidgetSnapshot snapshot) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, MovoWidgetProvider.class));
        SharedPreferences settings = context.getSharedPreferences(CONFIG, Context.MODE_PRIVATE);
        for (int id : ids) {
            String key = settings.getString(Integer.toString(id), "gallery");
            if (!WidgetCard.KEYS.contains(key)) key = "gallery";
            try {
                manager.updateAppWidget(id, views(context, manager.getAppWidgetOptions(id), snapshot, key));
            } catch (RuntimeException unavailable) {
                // Atomically replace the entire RemoteViews tree, including old text, bitmaps and intents.
                manager.updateAppWidget(id, views(context, new Bundle(), null, "gallery"));
            }
        }
        schedule(context, ids.length == 0 || snapshot == null ? 0 : snapshot.expires);
    }

    private static PendingIntent open(Context context, String key) {
        Intent launch = new Intent(Intent.ACTION_VIEW, Uri.parse(WidgetCard.route(key)), context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, 1, launch, FLAGS);
    }

    private static int accent(String tone, boolean dark) {
        switch (tone) {
            case "sky": return dark ? 0xff91c4ff : 0xff215eb5;
            case "berry": return dark ? 0xfff0a4e8 : 0xff843d83;
            case "clay": return dark ? 0xffffb898 : 0xff9d492c;
            default: return dark ? 0xff93e2ba : 0xff0a7149;
        }
    }

    // Never turn a clipped number into a smaller-looking amount. Hide it if it cannot fit.
    private static boolean fits(Context context, String text, int size, int dp) {
        float density = context.getResources().getDisplayMetrics().density;
        TextPaint paint = new TextPaint();
        paint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, size,
            context.getResources().getDisplayMetrics()));
        paint.setFakeBoldText(true);
        return dp > 0 && paint.measureText(text) <= (dp-4) * density;
    }

    static RemoteViews views(Context context, Bundle options, WidgetSnapshot snapshot, String key) {
        int width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 132);
        int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110);
        boolean compact = width < 190 && height < 174;
        RemoteViews views = new RemoteViews(context.getPackageName(), compact ? R.layout.movo_widget_compact : R.layout.movo_widget);
        int available = compact ? width - 24 : width - 84;
        boolean current = snapshot != null && WidgetSnapshot.unlocked(context) &&
            WidgetCard.current(snapshot.issued, snapshot.expires, System.currentTimeMillis());
        JSONObject row = current ? snapshot.cards.get(key) : null;
        boolean hidden = row == null || row.optBoolean("hidden",true);
        boolean quick = row != null && "quick".equals(key);
        String theme = row == null ? "system" : row.optString("theme");
        String tone = row == null ? "leaf" : row.optString("accent");
        boolean night = (context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
        boolean tinted = "tinted".equals(theme);
        boolean transparent = "transparent".equals(theme);
        boolean dark = tinted || transparent || "dark".equals(theme) || ("system".equals(theme) && night);
        int ink = dark ? 0xfff5fbf8 : 0xff15241d;
        int muted = dark ? 0xffe3ede8 : 0xff3a5147;
        int accent = tinted ? Color.WHITE : accent(tone, dark);
        if (tinted || transparent) {
            views.setInt(R.id.card_surface, "setBackgroundColor", transparent ? 0xbb152421 : accent(tone, false));
        } else views.setInt(R.id.card_surface, "setBackgroundResource", dark ? R.drawable.widget_night : R.drawable.widget_slate);

        views.setOnClickPendingIntent(R.id.card_surface, open(context, row == null ? "gallery" : key));
        views.setTextViewText(R.id.card_title, row == null ? context.getString(R.string.widget_gallery) : row.optString("title"));
        views.setTextColor(R.id.card_title, accent);
        String primary = hidden ? "••••" : (row.optBoolean("estimate") ? "≈ " : "") + row.optString("primary");
        String secondary = hidden ? "" : row.optString("secondary");
        String detail = hidden ? "" : row.optString("detail");
        int font = fits(context, primary, 18, available) ? 18 : 14;
        boolean canDisplay = !hidden && fits(context, primary, font, available);
        if (!canDisplay) primary = "••••";
        views.setTextViewText(R.id.card_primary, primary);
        views.setTextViewTextSize(R.id.card_primary, TypedValue.COMPLEX_UNIT_SP, font);
        views.setTextViewText(R.id.card_secondary, canDisplay && height>=132 && fits(context,secondary,13,available) ? secondary : "");
        views.setTextColor(R.id.card_primary, ink);
        views.setTextColor(R.id.card_secondary, muted);
        views.setTextColor(R.id.card_detail, muted);
        boolean showDetail = canDisplay && !detail.isEmpty() && height >= 200 && fits(context, detail, 12, width-24);
        views.setViewVisibility(R.id.card_detail, showDetail ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.card_detail, showDetail ? detail : "");
        views.setTextColor(R.id.card_time, muted);
        String time = hidden ? "MOVO" : DateFormat.getTimeFormat(context).format(new Date(snapshot.issued));
        views.setTextViewText(R.id.card_time, time);
        Bitmap pose = row == null ? null : WidgetArt.mascot(context, row, hidden);
        if (pose == null) views.setImageViewResource(R.id.card_pose, R.drawable.mascot_aries_rest);
        else views.setImageViewBitmap(R.id.card_pose, pose);
        Bitmap plot = !hidden && height >= 160 ? WidgetArt.chart(row, accent) : null;
        views.setViewVisibility(R.id.card_chart, plot == null ? View.GONE : View.VISIBLE);
        views.setImageViewBitmap(R.id.card_chart, plot);
        views.setViewVisibility(R.id.card_actions, quick && height>=154 ? View.VISIBLE : View.GONE);
        views.setTextColor(R.id.card_expense, accent);
        views.setTextColor(R.id.card_income, accent);
        views.setContentDescription(R.id.card_expense, context.getString(R.string.widget_expense));
        views.setContentDescription(R.id.card_income, context.getString(R.string.widget_income));
        views.setOnClickPendingIntent(R.id.card_expense, open(context, "quick"));
        views.setOnClickPendingIntent(R.id.card_income, open(context, "income"));
        return views;
    }
}
