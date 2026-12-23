package com.nasrinai.movo;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Path;

import org.json.JSONArray;
import org.json.JSONObject;

final class WidgetArt {
    // Six square poses in a 3 by 2 sheet, made by scripts/companion/widget_poses.py.
    private static final int TILE = 256;
    private static final int[] POSES = {
        R.drawable.atlas_aries, R.drawable.atlas_taurus, R.drawable.atlas_gemini, R.drawable.atlas_cancer, R.drawable.atlas_leo, R.drawable.atlas_virgo,
        R.drawable.atlas_libra, R.drawable.atlas_scorpio, R.drawable.atlas_sagittarius, R.drawable.atlas_capricorn, R.drawable.atlas_aquarius, R.drawable.atlas_pisces
    };
    static Bitmap mascot(Context context, JSONObject row, boolean hidden) {
        int index = WidgetCard.SIGNS.indexOf(row.optString("sign"));
        if (index < 0) return null;
        Bitmap atlas = BitmapFactory.decodeResource(context.getResources(), POSES[index]);
        if (atlas == null || atlas.getWidth() != TILE * 3 || atlas.getHeight() != TILE * 2) return null;
        String key = row.optString("key");
        int pose = "quick".equals(key) ? 1 : 0;
        if (!hidden) {
            if ("umbrella".equals(row.optString("pose"))) pose = 4;
            else if (row.optBoolean("garden")) pose = 5;
            else if ("companion".equals(key)) pose = 1;
            else if (("goals".equals(key) || "plans".equals(key) || "emergency".equals(key)) &&
                     row.optJSONArray("points").optInt(0, 0) == 100) pose = 2;
        }
        Bitmap frame = Bitmap.createBitmap(atlas, (pose % 3) * TILE, (pose / 3) * TILE, TILE, TILE);
        atlas.recycle();
        return frame;
    }

    static Bitmap chart(JSONObject row, int color) {
        JSONArray values = row.optJSONArray("points");
        if (values == null || values.length() == 0) return null;
        int count = values.length();
        String style = row.optString("style");
        String key = row.optString("key");
        boolean paired = "flow".equals(key) || "daily".equals(key) || "worth".equals(key);
        Bitmap image = Bitmap.createBitmap(360, 72, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(image);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(color);
        if (count == 1) {
            paint.setAlpha(45);
            canvas.drawRoundRect(new RectF(0, 27, 360, 45), 9, 9, paint);
            paint.setAlpha(255);
            canvas.drawRoundRect(new RectF(0, 27, values.optInt(0)*3.6f, 45), 9, 9, paint);
        } else if ("tiles".equals(style)) {
            float gap = 72f / ((count+6)/7);
            for (int i=0; i<count; i++) {
                float left = i%7*51, top = i/7*gap;
                paint.setAlpha(25 + values.optInt(i)*230/100);
                canvas.drawRoundRect(new RectF(left,top,left+47,top+gap-2), 3,3,paint);
            }
        } else if ("line".equals(style) && !paired) {
            Path line = new Path();
            for (int i=0; i<count; i++) {
                float x = 3f + i*354f/(count-1), y = 69f-values.optInt(i)*.66f;
                if (i == 0) line.moveTo(x,y); else line.lineTo(x,y);
            }
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(5);
            paint.setStrokeJoin(Paint.Join.ROUND);
            paint.setStrokeCap(Paint.Cap.ROUND);
            canvas.drawPath(line, paint);
        } else {
            float gap = 360f/count;
            for (int i=0; i<count; i++) {
                paint.setAlpha(paired && i%2 == 1 ? 115 : 255);
                canvas.drawRoundRect(new RectF(i*gap, 72f - .72f*values.optInt(i),
                    (i+1)*gap - Math.min(5f,gap/4),72f), 4,4,paint);
            }
        }
        return image;
    }
    private WidgetArt() {}
}
