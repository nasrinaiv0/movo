package com.nasrinai.movo;
import static org.junit.Assert.*;
import java.util.HashSet;
import org.junit.Test;
public class WidgetCardTest {
    @Test public void knownDestinationsAreUniqueAndNeverContainTransferData() {
        assertEquals(24, new HashSet<>(WidgetCard.KEYS).size());
        assertEquals(12, new HashSet<>(WidgetCard.SIGNS).size());
        for (String key : WidgetCard.KEYS) assertEquals("movo://widget/"+key, WidgetCard.route(key));
        for (String invalid : new String[]{null, "", "send", "login", "quick?amount=3", "quick\n", "../transfer", "account"})
            assertEquals("movo://widget/gallery", WidgetCard.route(invalid));
        assertEquals("movo://widget/income", WidgetCard.route("income"));
    }
    @Test public void lifetimeIsShortAndClosedAtExpiryOrClockRollback() {
        assertTrue(WidgetCard.current(100,3600100,3600099));
        assertFalse(WidgetCard.current(100,3600100,3600100));
        assertFalse(WidgetCard.current(100,3600101,100));
        assertFalse(WidgetCard.current(100,200,99));
        assertFalse(WidgetCard.current(-1,45,12));
    }
    @Test public void rejectControlCharactersAndMarkup() {
        assertTrue(WidgetCard.safeText("₱1.20",5));
        for (String s : new String[]{null, "", "<tag>", "a\n", "\u202e3", "123456"})
            assertFalse(WidgetCard.safeText(s,5));
    }
}
