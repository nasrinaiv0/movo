package com.nasrinai.movo;

import android.media.AudioAttributes;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;
import java.util.Set;

@CapacitorPlugin(name = "MovoSpeech")
public class MovoSpeechPlugin extends Plugin {
    private static final int MAX_TEXT_LENGTH = 3800;
    private static final String INTERRUPTED = "SPEECH_INTERRUPTED";
    private static final String OFFLINE_VOICE_REQUIRED = "SPEECH_OFFLINE_VOICE_REQUIRED";
    private final Handler main = new Handler(Looper.getMainLooper());
    private TextToSpeech engine;
    private PluginCall pending;
    private Runnable deadline;
    private boolean foreground = true;

    @PluginMethod
    public void speak(PluginCall call) {
        String id = call.getString("id", "");
        String text = call.getString("text", "");
        String language = call.getString("language", "");
        if (!id.matches("[0-9]{1,16}") || text.trim().isEmpty() || text.length() > MAX_TEXT_LENGTH || language.length() > 64) {
            call.reject("Invalid speech request.");
            return;
        }
        main.post(() -> {
            if (!foreground) {
                call.reject("Speech playback was interrupted.", INTERRUPTED);
                return;
            }
            finish(INTERRUPTED);
            pending = call;
            deadline = () -> finish("The device speech engine timed out.");
            main.postDelayed(deadline, 240_000);
            try {
                engine = new TextToSpeech(getContext().getApplicationContext(), result ->
                    main.post(() -> begin(call, id, text, language, result)));
            } catch (RuntimeException error) {
                finish("Speech playback is not available on this device.");
            }
        });
    }

    private void begin(PluginCall call, String id, String text, String language, int status) {
        if (pending != call) return;
        try {
            Voice voice = status == TextToSpeech.SUCCESS ? localVoice(engine.getVoices(), language) : null;
            if (voice == null || engine.setVoice(voice) != TextToSpeech.SUCCESS) {
                finish(OFFLINE_VOICE_REQUIRED);
                return;
            }
            engine.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build());
            engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String utteranceId) {}
                @Override public void onDone(String utteranceId) { complete(call, null); }
                @Override public void onError(String utteranceId) { complete(call, "The device speech engine could not play this reply."); }
                @Override public void onStop(String utteranceId, boolean interrupted) { complete(call, INTERRUPTED); }
            });
            if (engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) {
                finish("The device speech engine could not play this reply.");
            }
        } catch (RuntimeException error) {
            finish("Speech playback is not available on this device.");
        }
    }

    private static Voice localVoice(Set<Voice> voices, String language) {
        if (voices == null) return null;
        Locale[] preferred = { Locale.forLanguageTag(language), Locale.getDefault(), Locale.ENGLISH };
        Voice best = null;
        int bestRank = Integer.MAX_VALUE;
        for (Voice voice : voices) {
            if (voice.isNetworkConnectionRequired() || voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
            int rank = preferred.length * 2;
            for (int i = 0; i < preferred.length; i++) {
                Locale locale = preferred[i];
                if (locale.getLanguage().equals(voice.getLocale().getLanguage())) {
                    rank = i * 2 + (locale.equals(voice.getLocale()) ? 0 : 1);
                    break;
                }
            }
            if (rank < bestRank) {
                bestRank = rank;
                best = voice;
            }
        }
        return best;
    }

    private void complete(PluginCall call, String error) {
        main.post(() -> { if (pending == call) finish(error); });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            if (pending != null && pending.getString("id", "").equals(call.getString("id"))) finish(INTERRUPTED);
            call.resolve();
        });
    }

    private void finish(String error) {
        PluginCall call = pending;
        pending = null;
        if (deadline != null) main.removeCallbacks(deadline);
        deadline = null;
        TextToSpeech active = engine;
        engine = null;
        if (active != null) {
            try { active.stop(); } catch (RuntimeException ignored) { /* Engine disconnected. */ }
            try { active.shutdown(); } catch (RuntimeException ignored) { /* Engine disconnected. */ }
        }
        if (call != null) {
            if (error == null) call.resolve();
            else if (INTERRUPTED.equals(error)) call.reject("Speech playback was interrupted.", INTERRUPTED);
            else if (OFFLINE_VOICE_REQUIRED.equals(error)) call.reject("Install an offline voice in Android text-to-speech settings.", OFFLINE_VOICE_REQUIRED);
            else call.reject(error);
        }
    }

    @Override
    protected void handleOnPause() {
        main.post(() -> { foreground = false; finish(INTERRUPTED); });
    }

    @Override
    protected void handleOnResume() {
        main.post(() -> foreground = true);
    }

    @Override
    protected void handleOnDestroy() {
        handleOnPause();
    }
}
