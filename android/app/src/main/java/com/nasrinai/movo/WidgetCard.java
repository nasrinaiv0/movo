package com.nasrinai.movo;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/** Fixed display and navigation contract. No account identifier or arbitrary URL. */
final class WidgetCard {
    static final List<String> KEYS = Collections.unmodifiableList(Arrays.asList(
        "daily", "flow", "worth", "spending", "recent", "quick", "assets", "goals",
        "limits", "plans", "bills", "renewals", "debt", "emergency", "payday", "safe",
        "investments", "calendar", "categories", "heatmap", "challenge", "insights", "forecast", "companion"));
    static final List<String> SIGNS = Collections.unmodifiableList(Arrays.asList(
        "aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio",
        "sagittarius", "capricorn", "aquarius", "pisces"));
    static final long LIFETIME = 3600000L;

    static boolean current(long issued, long expires, long now) {
        return issued > 0 && issued <= now && now < expires && expires - issued <= LIFETIME;
    }

    static String route(String key) {
        return "movo://widget/" + (KEYS.contains(key) || "income".equals(key) ? key : "gallery");
    }

    static boolean safeText(String value, int max) {
        if (value == null || value.isEmpty() || value.codePointCount(0, value.length()) > max) return false;
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (Character.isISOControl(c) || c == '<' || c == '>' ||
                (c >= 0x202A && c <= 0x202E) || (c >= 0x2066 && c <= 0x2069)) return false;
        }
        return true;
    }

    private WidgetCard() {}
}
