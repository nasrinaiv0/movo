package com.nasrinai.movo;

import android.app.Activity;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.pdf.PdfDocument;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.print.pdf.PrintedPdfDocument;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;

import org.json.JSONArray;
import java.util.ArrayList;
import java.util.List;

/** Plain text only. The Print Framework owns the destination and final user consent. */
final class MonthlyReport extends PrintDocumentAdapter {
    private final Context context;
    private final boolean rtl;
    private final List<String[]> rows = new ArrayList<>();
    private final List<List<StaticLayout>> pages = new ArrayList<>();
    private PrintAttributes attributes;
    private static final int INSET = 18;

    MonthlyReport(Context context, JSONArray data, boolean rtl) {
        this.context = context.getApplicationContext();
        this.rtl = rtl;
        if (data == null || data.length() < 1 || data.length() > 3000) throw new IllegalArgumentException();
        int size = 0;
        for (int i = 0; i < data.length(); i++) {
            JSONArray fields = data.optJSONArray(i);
            if (fields == null) throw new IllegalArgumentException();
            String kind = fields.optString(0);
            if (!(kind.equals("title") || kind.equals("row") || kind.equals("heading") || kind.equals("note"))
                    || (i == 0 && !kind.equals("title")) || fields.length() != (kind.equals("row") ? 3 : 2))
                throw new IllegalArgumentException();
            String[] row = new String[fields.length()];
            for (int j = 0; j < fields.length(); j++) {
                Object raw = fields.opt(j);
                if (!(raw instanceof String)) throw new IllegalArgumentException();
                String text = (String)raw;
                if (text.length() > 800 || (size += text.length()) > 240000) throw new IllegalArgumentException();
                for (int k = 0; k < text.length(); k++) {
                    if (Character.isISOControl(text.charAt(k))) throw new IllegalArgumentException();
                }
                row[j] = text;
            }
            rows.add(row);
        }
    }

    boolean show(Activity activity) {
        PrintManager print = (PrintManager)activity.getSystemService(Context.PRINT_SERVICE);
        return print != null && !activity.isFinishing() && !activity.isDestroyed()
                && print.print("MOVO", this, null) != null;
    }

    private StaticLayout line(String[] row, int width) {
        boolean title = row[0].equals("title"), section = title || row[0].equals("heading");
        String text = (title ? "MOVO · " : "") + row[1] +
                (row.length == 3 ? "    \u2068" + row[2] + "\u2069" : "");
        TextPaint paint = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
        paint.setTextSize(title ? 20 : section ? 14 : 11);
        paint.setTypeface(section ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        paint.setColor(Color.BLACK);
        return StaticLayout.Builder.obtain(text, 0, text.length(), paint, width)
                .setTextDirection(rtl ? TextDirectionHeuristics.RTL : TextDirectionHeuristics.LTR)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL).setIncludePad(true).build();
    }

    @Override public void onLayout(PrintAttributes oldAttributes, PrintAttributes next,
            CancellationSignal cancel, LayoutResultCallback callback, Bundle extras) {
        pages.clear();
        attributes = next;
        PrintedPdfDocument doc = null;
        try {
            doc = new PrintedPdfDocument(context, attributes);
            Rect rect = doc.getPageContentRect();
            int width = rect.width() - INSET * 2, height = rect.height() - INSET * 2;
            if (width < 80 || height < 80) { callback.onLayoutFailed(null); return; }
            List<StaticLayout> page = new ArrayList<>();
            int y = 0;
            for (String[] row : rows) {
                if (cancel.isCanceled()) { callback.onLayoutCancelled(); return; }
                StaticLayout text = line(row, width);
                if (text.getHeight() > height) { callback.onLayoutFailed(null); return; }
                if (y + text.getHeight() > height) {
                    pages.add(page);
                    page = new ArrayList<>();
                    y = 0;
                }
                page.add(text);
                y += text.getHeight() + 6;
            }
            pages.add(page);
            PrintDocumentInfo info = new PrintDocumentInfo.Builder("MOVO.pdf")
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).setPageCount(pages.size()).build();
            callback.onLayoutFinished(info, true);
        } catch (RuntimeException failure) {
            callback.onLayoutFailed(null);
        } finally {
            if (doc != null) doc.close();
        }
    }

    @Override public void onWrite(PageRange[] ranges, ParcelFileDescriptor destination,
            CancellationSignal cancel, WriteResultCallback callback) {
        List<PageRange> written = new ArrayList<>();
        PrintedPdfDocument doc = null;
        try (ParcelFileDescriptor.AutoCloseOutputStream out =
                new ParcelFileDescriptor.AutoCloseOutputStream(destination)) {
            doc = new PrintedPdfDocument(context, attributes);
            for (int i = 0; i < pages.size(); i++) {
                if (cancel.isCanceled()) { callback.onWriteCancelled(); return; }
                boolean selected = false;
                for (PageRange range : ranges) {
                    if (i >= range.getStart() && i <= range.getEnd()) { selected = true; break; }
                }
                if (!selected) continue;
                PdfDocument.Page page = doc.startPage(i);
                try {
                    Canvas canvas = page.getCanvas();
                    canvas.translate(INSET, INSET);
                    for (StaticLayout text : pages.get(i)) {
                        text.draw(canvas);
                        canvas.translate(0, text.getHeight() + 6);
                    }
                } finally { doc.finishPage(page); }
                written.add(new PageRange(i,i));
            }
            if (cancel.isCanceled()) { callback.onWriteCancelled(); return; }
            doc.writeTo(out);
        } catch (java.io.IOException | RuntimeException failure) {
            callback.onWriteFailed(null);
            return;
        } finally {
            if (doc != null) doc.close();
        }
        callback.onWriteFinished(written.toArray(new PageRange[0]));
    }

    @Override public void onFinish() {
        rows.clear();
        pages.clear();
        attributes = null;
    }
}
