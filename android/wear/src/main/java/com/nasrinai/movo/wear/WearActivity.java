package com.nasrinai.movo.wear;

import android.animation.AnimatorInflater;
import android.app.Activity;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Layout;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.ImageView;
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
    /** Where a tapped action is. The watch never claims that anything was logged: only the phone can. */
    enum Handoff { SENDING, SENT, FAILED }

    private static final int BACKGROUND = Color.BLACK;
    private static final int BRAND = Color.rgb(8, 107, 58);
    private static final int QUIET = Color.rgb(24, 37, 30);
    private static final int MUTED = Color.rgb(153, 171, 161);
    private static final int FADE_MS = 220;
    private static final String UNREACHABLE = "Could not reach your phone. Open MOVO manually.";

    private final Button[] actions = new Button[4];
    private ScrollView scroll;
    private LinearLayout body;
    private FrameLayout page;
    private ScrollView pageScroll;
    private HandoffRing ring;
    private ImageView symbol;
    private TextView status;
    private ImageButton retry;
    private Handoff handoff;
    private int tapped;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private ListenableFuture<Void> request;
    private final Runnable requestTimeout = () -> {
        if (request != null && !request.isDone()) {
            stopAsking();
            show(Handoff.FAILED, UNREACHABLE);
        }
    };

    private void setActionsEnabled(boolean enabled) {
        for (Button action : actions) action.setEnabled(enabled);
    }

    // Fixed links only. The phone opens a blank entry or a page behind its own lock.
    private Button action(int index, String label, String description, String link, int icon, int fill, int gap) {
        Button action = new Button(this);
        action.setAllCaps(false);
        action.setText(label);
        action.setContentDescription(description);
        action.setTextColor(Color.WHITE);
        action.setTextSize(12);
        action.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        action.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        // Enlarged text needs the icon's room, or a long name would break in the middle of a word.
        boolean roomForIcon = getResources().getConfiguration().fontScale <= 1.3f;
        action.setCompoundDrawablesRelativeWithIntrinsicBounds(roomForIcon ? icon : 0, 0, 0, 0);
        action.setCompoundDrawablePadding(dp(9));
        soften(action, fill);
        action.setMinHeight(dp(48));
        action.setPadding(dp(13), dp(6), dp(8), dp(6));
        action.setOnClickListener(v -> {
            tapped = index;
            openOnPhone(link);
        });
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        layout.topMargin = gap;
        body.addView(action, layout);
        return action;
    }

    /** One flat rounded shape for every control: no shadow, no outline and no corner. */
    private void soften(View control, int fill) {
        control.setBackgroundResource(R.drawable.soft_button);
        control.setBackgroundTintList(ColorStateList.valueOf(fill));
        control.setStateListAnimator(AnimatorInflater.loadStateListAnimator(this, R.animator.soft_press));
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(BACKGROUND);
        getWindow().setNavigationBarColor(BACKGROUND);

        SwipeDismissFrameLayout root = new SwipeDismissFrameLayout(this);
        root.setBackgroundColor(BACKGROUND);
        root.addCallback(new SwipeDismissFrameLayout.Callback() {
            @Override public void onDismissed(SwipeDismissFrameLayout layout) { finish(); }
        });
        buildActions();
        buildHandoffPage();
        // Apply the round-screen inset now: on legacy (non edge-to-edge) windows the decor
        // consumes window insets, so the listener below may never run.
        fitRoundScreen(0, 0, 0, 0);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            fitRoundScreen(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        root.addView(scroll, fullSize());
        root.addView(page, fullSize());
        setContentView(root);
        root.requestApplyInsets();
        restore(state);
    }

    private static SwipeDismissFrameLayout.LayoutParams fullSize() {
        return new SwipeDismissFrameLayout.LayoutParams(
                SwipeDismissFrameLayout.LayoutParams.MATCH_PARENT, SwipeDismissFrameLayout.LayoutParams.MATCH_PARENT);
    }

    private ScrollView column(LinearLayout content) {
        ScrollView column = new ScrollView(this);
        column.setFillViewport(true);
        column.setVerticalScrollBarEnabled(false);
        column.setHorizontalScrollBarEnabled(false);
        // Rows melt away at the ends instead of being cut in a straight line.
        column.setVerticalFadingEdgeEnabled(true);
        column.setFadingEdgeLength(dp(22));
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);
        column.addView(content);
        return column;
    }

    private void buildActions() {
        body = new LinearLayout(this);
        scroll = column(body);

        TextView title = new TextView(this);
        title.setText("MOVO");
        title.setTextSize(15);
        title.setTextColor(Color.WHITE);
        title.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        title.setGravity(Gravity.CENTER_VERTICAL);
        title.setCompoundDrawablesRelativeWithIntrinsicBounds(R.drawable.ic_movo, 0, 0, 0);
        title.setCompoundDrawablePadding(dp(7));
        title.setPadding(0, 0, 0, dp(7));
        body.addView(title, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        actions[0] = action(0, "Quick Log on phone", "Open MOVO Quick Log on your paired Android phone",
                "movo://wear-log", R.drawable.ic_quick_log, BRAND, 0);
        actions[1] = action(1, "Add income", "Add income in MOVO on your paired Android phone",
                "movo://wear-log/income", R.drawable.ic_income, QUIET, dp(6));
        actions[2] = action(2, "Upcoming bills", "Open upcoming bills in MOVO on your paired Android phone",
                "movo://wear-log/bills", R.drawable.ic_bills, QUIET, dp(6));
        actions[3] = action(3, "Ask NasrinAI", "Ask NasrinAI in MOVO on your paired Android phone",
                "movo://wear-log/ask", R.drawable.ic_nasrin, QUIET, dp(6));

        TextView promise = new TextView(this);
        promise.setText("Your financial data stays on your phone.");
        promise.setTextColor(MUTED);
        promise.setTextSize(11);
        promise.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        promise.setBreakStrategy(Layout.BREAK_STRATEGY_BALANCED);
        promise.setGravity(Gravity.CENTER);
        promise.setPadding(0, dp(11), 0, 0);
        body.addView(promise);
    }

    /** Fills the screen, so the answer is seen wherever the tapped button was and nothing moves under a finger. */
    private void buildHandoffPage() {
        LinearLayout content = new LinearLayout(this);
        symbol = new ImageView(this);
        symbol.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        content.addView(symbol, new LinearLayout.LayoutParams(dp(34), dp(34)));

        status = new TextView(this);
        status.setTextColor(Color.WHITE);
        status.setTextSize(13);
        status.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        status.setGravity(Gravity.CENTER);
        status.setBreakStrategy(Layout.BREAK_STRATEGY_BALANCED);
        status.setPadding(0, dp(5), 0, dp(9));
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        content.addView(status);

        LinearLayout controls = new LinearLayout(this);
        controls.setGravity(Gravity.CENTER);
        ImageButton close = control(controls, "Close", R.drawable.ic_close, QUIET);
        close.setOnClickListener(v -> close());
        retry = control(controls, "Try again", R.drawable.ic_retry, BRAND);
        retry.setOnClickListener(v -> actions[tapped].performClick());
        content.addView(controls);

        ring = new HandoffRing(this);
        pageScroll = column(content);
        page = new FrameLayout(this);
        page.setBackgroundColor(BACKGROUND);
        page.addView(ring);
        page.addView(pageScroll);
        page.setVisibility(View.GONE);
    }

    private ImageButton control(LinearLayout row, String description, int icon, int fill) {
        ImageButton control = new ImageButton(this);
        control.setImageResource(icon);
        control.setContentDescription(description);
        soften(control, fill);
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(dp(48), dp(48));
        layout.setMargins(dp(5), 0, dp(5), 0);
        row.addView(control, layout);
        return control;
    }

    private void fitRoundScreen(int left, int top, int right, int bottom) {
        // The inscribed square keeps even enlarged, wrapping controls inside a round display.
        // Round up so a corner never lands a pixel outside the circle.
        boolean isRound = getResources().getConfiguration().isScreenRound();
        int width = getResources().getDisplayMetrics().widthPixels;
        int round = isRound ? (int) Math.ceil(width * 0.146447f) : dp(16);
        scroll.setPadding(Math.max(round, left), Math.max(round, top),
                Math.max(round, right), Math.max(round, bottom));
        // This page is narrow at both ends (a symbol and round buttons), so it may reach further up and down.
        int ends = isRound ? (int) Math.ceil(width * 0.085f) : dp(16);
        pageScroll.setPadding(Math.max(round, left), Math.max(ends, top),
                Math.max(round, right), Math.max(ends, bottom));
    }

    @Override public boolean onGenericMotionEvent(MotionEvent event) {
        if (event.getAction() == MotionEvent.ACTION_SCROLL
                && event.isFromSource(InputDevice.SOURCE_ROTARY_ENCODER)) {
            int dy = Math.round(-event.getAxisValue(MotionEvent.AXIS_SCROLL)
                    * ViewConfiguration.get(this).getScaledVerticalScrollFactor());
            (handoff == null ? scroll : pageScroll).scrollBy(0, dy);
            return true;
        }
        return super.onGenericMotionEvent(event);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        if (handoff != null) {
            boolean asking = request != null;
            state.putString("handoff", (asking ? Handoff.FAILED : handoff).name());
            state.putString("status", asking ? "Open MOVO on your phone to continue." : status.getText().toString());
            state.putInt("tapped", tapped);
        }
        super.onSaveInstanceState(state);
    }

    private void restore(Bundle state) {
        String saved = state == null ? null : state.getString("handoff");
        if (saved == null) return;
        tapped = state.getInt("tapped");
        show(Handoff.valueOf(saved), state.getString("status"));
    }

    @Override protected void onStop() {
        super.onStop();
        // A finished message is old news the next time the watch is opened.
        if (request == null && !isChangingConfigurations()) close();
    }

    @Override protected void onDestroy() {
        stopAsking();
        super.onDestroy();
    }

    private void stopAsking() {
        handler.removeCallbacks(requestTimeout);
        if (request != null) request.cancel(false);
        request = null;
        setActionsEnabled(true);
    }

    private void show(Handoff next, String message) {
        boolean opening = handoff == null;
        handoff = next;
        status.setText(message);
        symbol.setImageResource(next == Handoff.SENT ? R.drawable.ic_done : R.drawable.ic_phone);
        retry.setVisibility(next == Handoff.FAILED ? View.VISIBLE : View.GONE);
        ring.show(next);
        if (!opening) return;
        pageScroll.scrollTo(0, 0);
        fade(page, scroll);
    }

    /** Back to the actions. An answer that arrives later is ignored. */
    private void close() {
        stopAsking();
        if (handoff == null) return;
        handoff = null;
        ring.stop();
        fade(scroll, page);
    }

    private static void fade(View in, View out) {
        out.animate().alpha(0f).setDuration(FADE_MS).withEndAction(() -> out.setVisibility(View.INVISIBLE));
        in.setAlpha(in.getVisibility() == View.VISIBLE ? in.getAlpha() : 0f);
        in.setVisibility(View.VISIBLE);
        in.animate().alpha(1f).setDuration(FADE_MS).withEndAction(null);
    }

    private void openOnPhone(String link) {
        if (request != null) return;
        setActionsEnabled(false);
        show(Handoff.SENDING, "Connecting to phone…");
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(link))
                .addCategory(Intent.CATEGORY_BROWSABLE);
        final ListenableFuture<Void> pending;
        try {
            pending = new RemoteActivityHelper(this, getMainExecutor()).startRemoteActivity(open, null);
        } catch (RuntimeException error) {
            setActionsEnabled(true);
            show(Handoff.FAILED, UNREACHABLE);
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
                show(Handoff.SENT, "Continue in MOVO on your phone.");
            } catch (Exception error) {
                show(Handoff.FAILED, UNREACHABLE);
            }
        }, getMainExecutor());
    }
}
