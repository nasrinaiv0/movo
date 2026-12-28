package com.nasrinai.movo.wear;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.LinearInterpolator;

/**
 * A ring along the edge of the watch. A short arc travels while the phone is asked and closes
 * into a full circle when it answers. It stands still when the watch's animations are off.
 */
final class HandoffRing extends View {
    private static final float WAITING = 82f;
    private static final float FULL = 360f;

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF bounds = new RectF();
    private final float thickness;
    private float sweep;
    private float turn;
    private ValueAnimator travel;
    private ValueAnimator change;

    HandoffRing(Context context) {
        super(context);
        thickness = 5 * getResources().getDisplayMetrics().density;
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeWidth(thickness);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    void show(WearActivity.Handoff handoff) {
        stop();
        if (handoff == WearActivity.Handoff.SENDING) {
            sweep = WAITING;
            turn = 0;
            if (ValueAnimator.areAnimatorsEnabled()) {
                travel = ValueAnimator.ofFloat(0f, 360f);
                travel.setDuration(1300);
                travel.setRepeatCount(ValueAnimator.INFINITE);
                travel.setInterpolator(new LinearInterpolator());
                travel.addUpdateListener(frame -> { turn = (float) frame.getAnimatedValue(); invalidate(); });
                travel.start();
            }
        } else {
            change = ValueAnimator.ofFloat(sweep, handoff == WearActivity.Handoff.SENT ? FULL : 0f);
            change.setDuration(400);
            change.setInterpolator(new DecelerateInterpolator());
            change.addUpdateListener(frame -> { sweep = (float) frame.getAnimatedValue(); invalidate(); });
            change.start();
        }
        invalidate();
    }

    void stop() {
        if (travel != null) travel.cancel();
        if (change != null) change.cancel();
        travel = change = null;
    }

    @Override protected void onDetachedFromWindow() {
        stop();
        super.onDetachedFromWindow();
    }

    @Override protected void onDraw(Canvas canvas) {
        float edge = thickness / 2 + 2 * getResources().getDisplayMetrics().density;
        float radius = Math.min(getWidth(), getHeight()) / 2f - edge;
        bounds.set(getWidth() / 2f - radius, getHeight() / 2f - radius, getWidth() / 2f + radius, getHeight() / 2f + radius);
        paint.setColor(Color.rgb(24, 37, 30));
        canvas.drawOval(bounds, paint);
        if (sweep <= 0) return;
        paint.setColor(Color.rgb(34, 165, 101));
        canvas.drawArc(bounds, turn - 90, sweep, false, paint);
    }
}
