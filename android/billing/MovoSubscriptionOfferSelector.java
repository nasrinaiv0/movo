package ee.forgr.nativepurchases;

import java.util.List;
import java.util.function.Function;

/** MOVO policy: an explicitly quoted offer must match; unquoted selection uses only the requested base plan. */
public final class MovoSubscriptionOfferSelector {
    private MovoSubscriptionOfferSelector() {}

    public static <T> T select(List<T> offers, String basePlan, String quotedToken,
        Function<T, String> plan, Function<T, String> offerId, Function<T, String> token) {
        if (offers == null || basePlan == null || basePlan.trim().isEmpty()) return null;
        boolean quoted = quotedToken != null && !quotedToken.trim().isEmpty();
        T selected = null;
        for (T offer : offers) {
            if (offer == null || !basePlan.equals(plan.apply(offer))) continue;
            String candidateToken = token.apply(offer);
            if (candidateToken == null || candidateToken.trim().isEmpty()) continue;
            if (quoted ? !quotedToken.equals(candidateToken) : offerId.apply(offer) != null) continue;
            if (selected != null && !candidateToken.equals(token.apply(selected))) return null;
            selected = offer;
        }
        return selected;
    }
}
