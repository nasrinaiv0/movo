package com.nasrinai.movo;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MovoWidgets")
public final class MovoWidgetsPlugin extends Plugin {
    @PluginMethod public void status(PluginCall call) {
        JSObject reply = new JSObject();
        reply.put("widget", true);
        call.resolve(reply);
    }

    @PluginMethod public void publish(PluginCall call) {
        String packet = call.getString("packet");
        MovoWidgetProvider.IO.execute(() -> {
            try {
                WidgetSnapshot.save(getContext(), packet);
                MovoWidgetProvider.reload(getContext());
                call.resolve();
            } catch (Exception unavailable) {
                try { MovoWidgetProvider.erase(getContext()); } catch (Exception ignored) {}
                call.reject("widget_unavailable");
            }
        });
    }

    @PluginMethod public void clear(PluginCall call) {
        MovoWidgetProvider.IO.execute(() -> {
            try {
                MovoWidgetProvider.erase(getContext());
                call.resolve();
            } catch (Exception unavailable) {
                call.reject("widget_clear_failed");
            }
        });
    }
}
