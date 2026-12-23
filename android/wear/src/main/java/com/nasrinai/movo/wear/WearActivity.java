package com.nasrinai.movo.wear;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.wear.remote.interactions.RemoteActivityHelper;
import androidx.wear.widget.SwipeDismissFrameLayout;
import com.google.common.util.concurrent.ListenableFuture;

/**
 * Minimal privacy-first watch companion. No banking data, permission, login,
 * network call, or transaction mutation can occur on the watch.
 * A user tap hands one of four fixed, parameter-free URIs to the paired Android phone.
 */
public final class WearActivity extends Activity {
    private final int background = Color.BLACK;
    private final int foreground = Color.WHITE;
    private TextView status;
    private final Button[] actions = new Button[4];
    private ScrollView scroll;
    private LinearLayout body;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private ListenableFuture<Void> request;
    private final Runnable requestTimeout = () -> {
        if (request != null && !request.isDone()) {
            request.cancel(false);
            request = null;
            setActionsEnabled(true);
            status.setText("Could not reach your phone. Open MOVO manually.");
        }
    };

    private void setActionsEnabled(boolean enabled) {
        for (Button action : actions) action.setEnabled(enabled);
    }

    // Fixed links only. The phone opens a blank entry or a page behind its own lock.
    private Button action(String label, String description, String link, int fill, int gap) {
        Button action = new Button(this);
        action.setAllCaps(false);
        action.setText(label);
        action.setContentDescription(description);
        action.setTextColor(Color.WHITE);
        action.setBackgroundTintList(android.content.res.ColorStateList.valueOf(fill));
        action.setMinHeight(dp(48));
        action.setTextSize(14);
        action.setPadding(dp(8), dp(12), dp(8), dp(12));
        action.setOnClickListener(v -> openOnPhone(link));
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        layout.topMargin = gap;
        body.addView(action, layout);
        return action;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(background);
        getWindow().setNavigationBarColor(background);

        SwipeDismissFrameLayout root = new SwipeDismissFrameLayout(this);
        root.setBackgroundColor(background);
        root.addCallback(new SwipeDismissFrameLayout.Callback() {
            @Override public void onDismissed(SwipeDismissFrameLayout layout) { finish(); }
        });
        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setHorizontalScrollBarEnabled(false);
        scroll.setBackgroundColor(background);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setGravity(Gravity.CENTER);
        // Apply the round-screen inset now: on legacy (non edge-to-edge) windows the decor
        // consumes window insets, so the listener below may never run.
        fitRoundScreen(0, 0, 0, 0);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            fitRoundScreen(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });

        TextView title = new TextView(this);
        title.setText("MOVO");
        title.setTextSize(25);
        title.setTextColor(foreground);
        title.setTypeface(null, 1);
        title.setGravity(Gravity.CENTER);
        body.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("Money Organizer & Visual Outflow");
        subtitle.setGravity(Gravity.CENTER);
        subtitle.setTextSize(11);
        subtitle.setTextColor(Color.rgb(190, 210, 199));
        subtitle.setPadding(0, dp(5), 0, dp(14));
        body.addView(subtitle);

        actions[0] = action("Quick Log on phone", "Open MOVO Quick Log on your paired Android phone",
                "movo://wear-log", Color.rgb(9, 107, 58), 0);

        status = new TextView(this);
        status.setText(state == null ? "Your financial data stays on your phone." : state.getString("status", "Open MOVO manually on your phone."));
        status.setTextColor(Color.rgb(190, 210, 199));
        status.setTextSize(12);
        status.setGravity(Gravity.CENTER);
        status.setPadding(0, dp(13), 0, 0);
        body.addView(status);

        int quiet = Color.rgb(38, 44, 41);
        actions[1] = action("Add income", "Add income in MOVO on your paired Android phone",
                "movo://wear-log/income", quiet, dp(13));
        actions[2] = action("Upcoming bills", "Open upcoming bills in MOVO on your paired Android phone",
                "movo://wear-log/bills", quiet, dp(6));
        actions[3] = action("Ask NasrinAI", "Ask NasrinAI in MOVO on your paired Android phone",
                "movo://wear-log/ask", quiet, dp(6));

        scroll.addView(body);
        root.addView(scroll, new SwipeDismissFrameLayout.LayoutParams(
                SwipeDismissFrameLayout.LayoutParams.MATCH_PARENT, SwipeDismissFrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        root.requestApplyInsets();
    }

    private void fitRoundScreen(int left, int top, int right, int bottom) {
        // The inscribed square keeps even enlarged, wrapping controls inside a round display.
        // Round up so a corner never lands a pixel outside the circle.
        int round = getResources().getConfiguration().isScreenRound()
                ? (int) Math.ceil(getResources().getDisplayMetrics().widthPixels * 0.146447f) : dp(16);
        scroll.setPadding(Math.max(round, left), Math.max(round, top),
                Math.max(round, right), Math.max(round, bottom));
    }

    @Override public boolean onGenericMotionEvent(MotionEvent event) {
        if (event.getAction() == MotionEvent.ACTION_SCROLL
                && event.isFromSource(InputDevice.SOURCE_ROTARY_ENCODER)) {
            int dy = Math.round(-event.getAxisValue(MotionEvent.AXIS_SCROLL)
                    * ViewConfiguration.get(this).getScaledVerticalScrollFactor());
            scroll.scrollBy(0, dy);
            return true;
        }
        return super.onGenericMotionEvent(event);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        state.putString("status", request == null ? status.getText().toString() : "Open MOVO on your phone to continue.");
        super.onSaveInstanceState(state);
    }

    @Override protected void onDestroy() {
        handler.removeCallbacks(requestTimeout);
        if (request != null) request.cancel(false);
        request = null;
        super.onDestroy();
    }

    private void openOnPhone(String link) {
        if (request != null) return;
        setActionsEnabled(false);
        status.setText("Connecting to phone…");
        // The message sits under Quick Log: bring it into view when a lower button was tapped.
        status.requestRectangleOnScreen(new Rect(0, 0, status.getWidth(), status.getHeight()));
        Intent handoff = new Intent(Intent.ACTION_VIEW, Uri.parse(link))
                .addCategory(Intent.CATEGORY_BROWSABLE);
        final ListenableFuture<Void> pending;
        try {
            pending = new RemoteActivityHelper(this, getMainExecutor()).startRemoteActivity(handoff, null);
        } catch (RuntimeException error) {
            setActionsEnabled(true);
            status.setText("Could not reach your phone. Open MOVO manually.");
            return;
        }
        request = pending;
        handler.postDelayed(requestTimeout, 15000);
        pending.addListener(() -> {
            if (isFinishing() || isDestroyed() || request != pending) return;
            handler.removeCallbacks(requestTimeout);
            request = null;
            setActionsEnabled(true);
            try {
                pending.get();
                status.setText("Continue in MOVO on your phone.");
            } catch (Exception error) {
                status.setText("Could not reach your phone. Open MOVO manually.");
            }
        }, getMainExecutor());
    }
}
