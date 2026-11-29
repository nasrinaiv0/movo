package com.nasrinai.movo;

import ee.forgr.nativepurchases.MovoSubscriptionOfferSelector;
import java.util.List;
import org.junit.Test;
import static org.junit.Assert.*;

public class SubscriptionOfferSelectionTest {
    record Offer(String plan, String id, String token) {}
    private Offer select(List<Offer> offers, String plan, String token) {
        return MovoSubscriptionOfferSelector.select(offers, plan, token, Offer::plan, Offer::id, Offer::token);
    }
    @Test public void basePlanFallbackIgnoresPromotionsAndOrder() {
        Offer promo = new Offer("monthly", "promo", "p"), base = new Offer("monthly", null, "b");
        assertSame(base, select(List.of(promo, new Offer("annual", null, "a"), base), "monthly", null));
        assertSame(base, select(List.of(base), "monthly", null));
        assertSame(promo, select(List.of(base, promo), "monthly", "p"));
    }
    @Test public void absentOrStaleOfferNeverSubstitutesAnotherCharge() {
        Offer base = new Offer("monthly", null, "b");
        assertNull(select(List.of(base), "monthly", "stale"));
        assertNull(select(List.of(base), "annual", null));
        assertNull(select(List.of(new Offer("monthly", "promo", "p")), "monthly", null));
        assertNull(select(null, "monthly", null));
        assertNull(select(List.of(new Offer("monthly", null, "")), "monthly", null));
        assertNull(select(List.of(base, new Offer("monthly", null, "other")), "monthly", null));
    }
}
