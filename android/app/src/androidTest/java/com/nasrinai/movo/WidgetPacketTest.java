package com.nasrinai.movo;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class WidgetPacketTest {
    private JSONObject example(boolean hidden) throws Exception {
        JSONObject card = new JSONObject().put("key","daily").put("title","Daily summary")
            .put("theme","system").put("accent","leaf").put("sign","leo")
            .put("style","bars").put("hidden",hidden);
        if (!hidden) card.put("primary","₱12.30").put("secondary","").put("detail","")
            .put("estimate",false).put("points",new JSONArray().put(30).put(90))
            .put("pose","rest").put("garden",false);
        return card;
    }

    private WidgetSnapshot parse(JSONObject... rows) throws Exception {
        JSONArray cards = new JSONArray();
        for (JSONObject row : rows) cards.put(row);
        return new WidgetSnapshot(new JSONObject().put("issued",1000).put("version",1)
            .put("expires",30000).put("rows",cards).toString(), 1200);
    }

    private void invalid(JSONObject... rows) throws Exception {
        try { parse(rows); fail("accepted invalid packet"); }
        catch (java.io.IOException | org.json.JSONException expected) { /* fails closed */ }
    }

    @Test public void readsAllCardsAcrossEveryStaticAtlas() throws Exception {
        JSONObject[] rows = new JSONObject[24];
        for (int i=0; i<24; i++) rows[i] = example(i<12).put("key",WidgetCard.KEYS.get(i))
            .put("sign",WidgetCard.SIGNS.get(i%12));
        WidgetSnapshot saved = parse(rows);
        assertEquals(24, saved.cards.size());
        assertFalse(saved.cards.get("daily").has("points"));
        assertEquals("₱12.30", saved.cards.get("forecast").getString("primary"));
    }

    @Test public void hiddenCannotCarryValuesOrIdentity() throws Exception {
        invalid(example(true).put("primary","test"));
        invalid(example(true).put("owner","id"));
        invalid(example(true).put("hidden","false"));
        invalid(example(false).put("hidden",true));
        invalid(example(false).put("link","movo://log"));
    }

    @Test public void rejectsSpoofingInvalidGraphsAndDuplicateCards() throws Exception {
        invalid(example(false),example(true));
        invalid(example(false).put("points",new JSONArray().put(101)));
        invalid(example(false).put("points",new JSONArray().put("99")));
        invalid(example(false).put("primary","\u202E1.00"));
        invalid(example(false).put("key","../log"));
        invalid(example(false).put("sign","unrelated"));
        invalid();
    }
}
