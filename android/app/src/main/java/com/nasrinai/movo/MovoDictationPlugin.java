package com.nasrinai.movo;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/** One explicit foreground utterance. No remote recognizer, no audio or text log. */
@CapacitorPlugin(name = "MovoDictation", permissions = {
    @Permission(alias = "mic", strings = {Manifest.permission.RECORD_AUDIO})
})
public class MovoDictationPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private PluginCall active;
    private SpeechRecognizer listener;
    private boolean foreground = true;
    private final Runnable expiry = () -> finish(null);

    @PluginMethod public void startLocalSpeech(PluginCall call) {
        main.post(() -> {
            try {
                if (Build.VERSION.SDK_INT < 31 || !foreground || active != null ||
                    !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
                    call.reject("local_speech_unavailable");
                    return;
                }
                active = call;
                main.postDelayed(expiry, 30000);
                if (getPermissionState("mic") != PermissionState.GRANTED)
                    requestPermissionForAlias("mic",call,"microphonePermission");
                else listen(call);
            } catch (RuntimeException failure) {
                if (active == call) finish(null);
                else call.reject("local_speech_unavailable");
            }
        });
    }

    @PermissionCallback private void microphonePermission(PluginCall call) {
        main.post(() -> listen(call));
    }

    private void listen(PluginCall call) {
        if (active != call) return;
        if (Build.VERSION.SDK_INT < 31 || !foreground ||
            getPermissionState("mic") != PermissionState.GRANTED) { finish(null); return; }
        try {
            String locale = call.getString("language", "en-US");
            if (!locale.matches("[a-zA-Z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}")) { finish(null); return; }
            SpeechRecognizer recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            listener = recognizer;
            recognizer.setRecognitionListener(new RecognitionListener() {
                public void onReadyForSpeech(Bundle params) {}
                public void onBeginningOfSpeech() {}
                public void onRmsChanged(float rmsdB) {}
                public void onBufferReceived(byte[] buffer) {}
                public void onEndOfSpeech() {}
                public void onError(int error) { if (listener == recognizer) finish(null); }
                public void onResults(Bundle results) {
                    if (listener != recognizer) return;
                    ArrayList<String> rows = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    finish(rows == null || rows.isEmpty() ? null : rows.get(0));
                }
                public void onPartialResults(Bundle results) {}
                public void onEvent(int eventType, Bundle params) {}
            });
            Intent request = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            request.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            request.putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale);
            request.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
            request.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,false);
            request.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
            recognizer.startListening(request);
        } catch (RuntimeException failure) { finish(null); }
    }

    private void finish(String text) {
        PluginCall call = active;
        active = null;
        main.removeCallbacks(expiry);
        SpeechRecognizer recognizer = listener;
        listener = null;
        if (recognizer != null) {
            try { recognizer.cancel(); } catch (RuntimeException ignored) {}
            try { recognizer.destroy(); } catch (RuntimeException ignored) {}
        }
        if (call == null) return;
        if (!foreground || text == null || text.trim().isEmpty() || text.length() > 300) {
            call.reject("local_speech_unavailable");
            return;
        }
        JSObject response = new JSObject();
        response.put("text",text);
        call.resolve(response);
    }

    @PluginMethod public void stopLocalSpeech(PluginCall call) {
        main.post(() -> { finish(null); call.resolve(); });
    }
    @Override protected void handleOnStop() {
        main.post(() -> { foreground = false; finish(null); });
    }
    @Override protected void handleOnResume() { main.post(() -> foreground = true); }
    @Override protected void handleOnDestroy() { handleOnStop(); }
}
