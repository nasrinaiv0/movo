package com.nasrinai.movo;

import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.BroadcastReceiver;
import android.content.IntentFilter;
import android.os.PowerManager;
import androidx.core.content.ContextCompat;
import android.content.ComponentName;
import android.content.pm.PackageManager;
import java.util.ArrayList;
import java.util.List;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.BitmapFactory;
import android.net.Uri;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.util.UUID;
import android.os.Build;
import android.os.PersistableBundle;
import android.provider.Settings;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;
import com.android.installreferrer.api.InstallReferrerClient;
import com.android.installreferrer.api.InstallReferrerStateListener;
import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.concurrent.atomic.AtomicBoolean;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Device-only vault for Supabase auth values. The AES-256 key is generated
 * inside Android Keystore, is not exportable, and is not included in backups.
 * Preferences contain only ciphertext and per-record random GCM IVs.
 * A failed Keystore call NEVER falls back to storing credentials as plaintext.
 */
@CapacitorPlugin(name = "MovoNative")
public class MovoNativePlugin extends Plugin {
    private static final String KEY_ALIAS = "com.nasrinai.movo.auth.aes.v1";
    private static final String PREFS = "movo_auth_ciphertext";
    private static final String STORE_NAME = "AndroidKeyStore";
    private static final int GCM_TAG_BITS = 128;
    private static final int IV_SIZE = 12;

    private final BroadcastReceiver powerChanges = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent event) {
            notifyListeners("powerMode", powerState());
        }
    };

    private JSObject powerState() {
        PowerManager manager = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        JSObject result = new JSObject();
        result.put("lowPower", manager != null && manager.isPowerSaveMode());
        return result;
    }

    @Override public void load() {
        super.load();
        ContextCompat.registerReceiver(getContext(), powerChanges,
                new IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override protected void handleOnDestroy() {
        getContext().unregisterReceiver(powerChanges);
        super.handleOnDestroy();
    }

    @PluginMethod public void getPowerMode(PluginCall call) { call.resolve(powerState()); }

    @PluginMethod
    public void printMonthlyReview(PluginCall call) {
        final MonthlyReport document;
        try {
            document = new MonthlyReport(getContext(), call.getArray("rows"), Boolean.TRUE.equals(call.getBoolean("rtl")));
        } catch (RuntimeException invalid) {
            call.reject("invalid_report");
            return;
        }
        android.app.Activity activity = getActivity();
        if (activity == null) { call.reject("print_unavailable"); return; }
        activity.runOnUiThread(() -> {
            try {
                if (activity.hasWindowFocus() && document.show(activity)) {
                    call.resolve();
                } else {
                    call.reject("print_unavailable");
                }
            } catch (RuntimeException failure) {
                call.reject("print_unavailable");
            }
        });
    }

    private String friendInviteUrl(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.matches("https://movo\\.nasrinai\\.com/friend#invite=[A-Za-z0-9_-]{43}")) {
            call.reject("invalid_friend_invite");
            return null;
        }
        return url;
    }

    @PluginMethod
    public void shareFriendInvite(PluginCall call) {
        String url = friendInviteUrl(call);
        if (url == null) return;
        final Uri imageUri;
        String image = call.getString("image");
        try {
            if (image != null) {
                String prefix = "data:image/png;base64,";
                if (!image.startsWith(prefix) || image.length() > 1500000) throw new IllegalArgumentException();
                byte[] bytes = Base64.decode(image.substring(prefix.length()), Base64.DEFAULT);
                byte[] signature = {(byte)137,80,78,71,13,10,26,10};
                if (bytes.length < 24 || bytes.length > 1000000) throw new IllegalArgumentException();
                for (int i = 0; i < signature.length; i++) if (bytes[i] != signature[i]) throw new IllegalArgumentException();
                BitmapFactory.Options bounds = new BitmapFactory.Options(); bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
                if (bounds.outWidth < 1 || bounds.outHeight < 1 || bounds.outWidth > 1200 || bounds.outHeight > 1200) throw new IllegalArgumentException();
                File folder = new File(getContext().getCacheDir(), "friend-invites");
                if (!folder.isDirectory() && !folder.mkdirs()) throw new java.io.IOException();
                File[] previous = folder.listFiles();
                if (previous != null) for (File item : previous) {
                    if (item.lastModified() < System.currentTimeMillis() - 3600000L) item.delete();
                }
                File file = new File(folder, UUID.randomUUID().toString() + ".png");
                try (FileOutputStream output = new FileOutputStream(file)) { output.write(bytes); }
                imageUri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
                getBridge().getWebView().postDelayed(() -> file.delete(), 3600000L);
            } else imageUri = null;
        } catch (Exception error) { call.reject("invalid_friend_card"); return; }
        getActivity().runOnUiThread(() -> {
            Intent share = new Intent(Intent.ACTION_SEND);
            share.setType(imageUri == null ? "text/plain" : "image/png");
            if (imageUri != null) {
                share.putExtra(Intent.EXTRA_STREAM, imageUri);
                share.setClipData(ClipData.newRawUri("MOVO friend profile", imageUri));
                share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }
            share.putExtra(Intent.EXTRA_TEXT, url);
            try {
                getActivity().startActivity(Intent.createChooser(share, null));
                call.resolve();
            } catch (android.content.ActivityNotFoundException e) {
                call.reject("share_unavailable");
            }
        });
    }

    @PluginMethod
    public void copyFriendInvite(PluginCall call) {
        String url = friendInviteUrl(call);
        if (url == null) return;
        getActivity().runOnUiThread(() -> {
            ClipboardManager clipboard = getContext().getSystemService(ClipboardManager.class);
            if (clipboard == null) {
                call.reject("clipboard_unavailable");
                return;
            }
            ClipData clip = ClipData.newPlainText("MOVO", url);
            PersistableBundle extras = new PersistableBundle();
            extras.putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true);
            clip.getDescription().setExtras(extras);
            clipboard.setPrimaryClip(clip);
            call.resolve();
        });
    }

    private LauncherIconSelection.Components launcherComponents(Context context, PackageManager pm) {
        return new LauncherIconSelection.Components() {
                private ComponentName component(int i) {
                    return new ComponentName(context.getPackageName(), LauncherIconSelection.className(i));
                }
                @Override public boolean enabled(int i) {
                    int state = pm.getComponentEnabledSetting(component(i));
                    return state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                        || (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && i == 0);
                }
                @Override public boolean resolves(int selected) {
                    Intent query = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(context.getPackageName());
                    List<android.content.pm.ResolveInfo> found = pm.queryIntentActivities(query, 0);
                    if (found.size() != 1) return false;
                    android.content.pm.ActivityInfo info = found.get(0).activityInfo;
                    return info != null && LauncherIconSelection.className(selected).equals(info.name)
                        && MainActivity.class.getName().equals(info.targetActivity);
                }
                @Override public void set(int i, boolean enabled) {
                    pm.setComponentEnabledSetting(component(i), enabled
                        ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                        : PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                }
                @Override public void batch(int selected) {
                    if (Build.VERSION.SDK_INT < 33) throw new IllegalStateException("Atomic launcher update unavailable");
                    List<PackageManager.ComponentEnabledSetting> changes = new ArrayList<>();
                    for (int i=0; i<LauncherIconSelection.COUNT; i++) {
                        changes.add(new PackageManager.ComponentEnabledSetting(component(i),
                            i == selected ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                                : PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP));
                    }
                    pm.setComponentEnabledSettings(changes);
                }

            };
    }

    /** Read-only capability and current resolved alias, not an OEM home-screen cache guarantee. */
    @PluginMethod
    public void getAppIconState(PluginCall call) {
        final Context context = getContext();
        final PackageManager pm = context.getPackageManager();
        try {
            for (int i=0; i<LauncherIconSelection.COUNT; i++) {
                android.content.pm.ActivityInfo info = pm.getActivityInfo(
                    new ComponentName(context.getPackageName(), LauncherIconSelection.className(i)),
                    PackageManager.MATCH_DISABLED_COMPONENTS);
                if (!MainActivity.class.getName().equals(info.targetActivity) || info.icon == 0) {
                    throw new PackageManager.NameNotFoundException();
                }
            }
            int selected = LauncherIconSelection.confirmed(launcherComponents(context, pm));
            JSObject state = new JSObject();
            state.put("supported", true);
            if (selected >= 0) state.put("name", LauncherIconSelection.name(selected));
            call.resolve(state);
        } catch (PackageManager.NameNotFoundException error) {
            JSObject state = new JSObject();
            state.put("supported", false);
            call.resolve(state);
        } catch (RuntimeException error) {
            call.reject("app_icon_state_unavailable");
        }
    }

    /** Cosmetic, allowlisted launcher aliases only. No package or Activity supplied by JS. */
    @PluginMethod
    public void setAppIcon(PluginCall call) {
        final String name = call.getString("name");
        try {
            LauncherIconSelection.index(name);
            final Context context = getContext();
            final PackageManager pm = context.getPackageManager();
            int selected = LauncherIconSelection.apply(launcherComponents(context, pm), name, Build.VERSION.SDK_INT >= 33);
            JSObject result = new JSObject();
            result.put("name", LauncherIconSelection.name(selected));
            call.resolve(result);
        } catch (RuntimeException error) {
            call.reject("app_icon_change_failed");
        }
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private String validateKey(PluginCall call) {
        final String key = call.getString("key");
        if (key == null || !(key.equals("movo-autolog-key") || key.equals("movo-finance-cache-key-v1") || key.equals("movo-finance-vault-key-v1") || (key.startsWith("sb-") && key.contains("-auth-token"))) || key.length() >= 128) {
            call.reject("invalid_secure_auth_key");
            return null;
        }
        return key;
    }

    private SecretKey getOrCreateKey() throws Exception {
        final KeyStore store = KeyStore.getInstance(STORE_NAME);
        store.load(null);
        if (store.containsAlias(KEY_ALIAS)) {
            final KeyStore.Entry entry = store.getEntry(KEY_ALIAS, null);
            if (!(entry instanceof KeyStore.SecretKeyEntry)) throw new IllegalStateException("invalid_keystore_entry");
            return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
        }
        final KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE_NAME);
        final KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build();
        generator.init(spec);
        return generator.generateKey();
    }

    /**
     * One referral award per device (owner, 2026-12-22). ANDROID_ID belongs to this app's signing key and this device and
     * stays the same when the app is removed and installed again. JavaScript receives a one-way hash of it. Without a
     * value the call is rejected: a temporary one would count as a new device.
     */
    @PluginMethod
    public void referralDevice(PluginCall call) {
        try {
            final String device = Settings.Secure.getString(getContext().getContentResolver(), Settings.Secure.ANDROID_ID);
            if (device == null || device.length() < 8) {
                call.reject("referral_device_unavailable");
                return;
            }
            final byte[] digest = MessageDigest.getInstance("SHA-256")
                .digest(("movo-referral-device:v1:android:" + device).getBytes(StandardCharsets.UTF_8));
            final StringBuilder id = new StringBuilder(digest.length * 2);
            for (byte b : digest) id.append(String.format(java.util.Locale.ROOT, "%02x", b & 0xff));
            final JSObject result = new JSObject();
            result.put("id", id.toString());
            call.resolve(result);
        } catch (Exception e) {
            call.reject("referral_device_unavailable");
        }
    }

    /**
     * Referral download links (api/download.js): Google Play keeps the "referrer" value of the store link that led to
     * this install, e.g. "utm_source=movo_referral&utm_medium=qr&movo_ref=M78038". Returns that text (or "" when there
     * is none, Play is unavailable, or the app was not installed from Play). Read once by src/lib/installReferral.js;
     * the app only keeps a valid referral code from it, and the server decides whether the code counts.
     */
    @PluginMethod
    public void installReferrer(PluginCall call) {
        final AtomicBoolean answered = new AtomicBoolean(false);
        final InstallReferrerClient client;
        try {
            client = InstallReferrerClient.newBuilder(getContext()).build();
        } catch (Exception e) {
            resolveReferrer(call, answered, "");
            return;
        }
        try {
            client.startConnection(new InstallReferrerStateListener() {
                @Override
                public void onInstallReferrerSetupFinished(int responseCode) {
                    String referrer = "";
                    if (responseCode == InstallReferrerClient.InstallReferrerResponse.OK) {
                        try {
                            final String value = client.getInstallReferrer().getInstallReferrer();
                            if (value != null && value.length() <= 1024) referrer = value;
                        } catch (Exception ignored) {
                            referrer = "";
                        }
                    }
                    try { client.endConnection(); } catch (Exception ignored) { }
                    resolveReferrer(call, answered, referrer);
                }

                @Override
                public void onInstallReferrerServiceDisconnected() {
                    resolveReferrer(call, answered, "");
                }
            });
        } catch (Exception e) {
            resolveReferrer(call, answered, "");
        }
    }

    private void resolveReferrer(PluginCall call, AtomicBoolean answered, String referrer) {
        if (!answered.compareAndSet(false, true)) return;
        final JSObject result = new JSObject();
        result.put("referrer", referrer);
        call.resolve(result);
    }

    /**
     * Rate MOVO (src/lib/reviewPrompt.js): Google Play's own in-app review card. Play decides whether it appears
     * (quota) and never reports what was rated; MOVO only learns that the flow finished.
     */
    @PluginMethod
    public void requestReview(PluginCall call) {
        final android.app.Activity activity = getActivity();
        final JSObject result = new JSObject();
        if (activity == null) {
            result.put("requested", false);
            call.resolve(result);
            return;
        }
        final ReviewManager manager = ReviewManagerFactory.create(activity);
        manager.requestReviewFlow().addOnCompleteListener(request -> {
            if (!request.isSuccessful()) {
                result.put("requested", false);
                call.resolve(result);
                return;
            }
            final ReviewInfo info = request.getResult();
            manager.launchReviewFlow(activity, info).addOnCompleteListener(done -> {
                result.put("requested", true);
                call.resolve(result);
            });
        });
    }

    private final AtomicBoolean authenticating = new AtomicBoolean(false);

    private boolean strongBiometrics() {
        if (android.os.Build.VERSION.SDK_INT < 30) return false;
        android.hardware.biometrics.BiometricManager manager =
            getContext().getSystemService(android.hardware.biometrics.BiometricManager.class);
        return manager != null && manager.canAuthenticate(
            android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG)
            == android.hardware.biometrics.BiometricManager.BIOMETRIC_SUCCESS;
    }

    @PluginMethod
    public void biometricStatus(PluginCall call) {
        boolean ready;
        try { ready = strongBiometrics(); } catch (RuntimeException e) { ready = false; }
        JSObject result = new JSObject();
        result.put("available", ready);
        result.put("type", ready ? "biometric" : "none");
        call.resolve(result);
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        android.app.Activity host = getActivity();
        if (android.os.Build.VERSION.SDK_INT < 30 || host == null || !authenticating.compareAndSet(false, true)) {
            call.reject("authentication_unavailable");
            return;
        }
        host.runOnUiThread(() -> {
            AtomicBoolean answered = new AtomicBoolean();
            java.util.function.Consumer<Boolean> finish = success -> {
                if (!answered.compareAndSet(false, true)) return;
                authenticating.set(false);
                JSObject result = new JSObject();
                result.put("success", success);
                call.resolve(result);
            };
            try {
                if (android.os.Build.VERSION.SDK_INT < 30 || !strongBiometrics() || host.isFinishing()) {
                    finish.accept(false);
                    return;
                }
                android.hardware.biometrics.BiometricPrompt prompt =
                    new android.hardware.biometrics.BiometricPrompt.Builder(host)
                        .setTitle("MOVO")
                        .setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG)
                        .setNegativeButton(host.getString(android.R.string.cancel), host.getMainExecutor(),
                            (dialog, which) -> finish.accept(false)).build();
                prompt.authenticate(new android.os.CancellationSignal(), host.getMainExecutor(),
                    new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                        @Override public void onAuthenticationError(int code, CharSequence message) {
                            finish.accept(false);
                        }
                        @Override public void onAuthenticationSucceeded(
                            android.hardware.biometrics.BiometricPrompt.AuthenticationResult result) {
                            finish.accept(result.getAuthenticationType() ==
                                android.hardware.biometrics.BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC);
                        }
                    });
            } catch (RuntimeException e) { finish.accept(false); }
        });
    }

    @PluginMethod
    public void secureGet(PluginCall call) {
        final String key = validateKey(call);
        if (key == null) return;
        final String blob = prefs().getString(key, null);
        final JSObject out = new JSObject();
        if (blob == null) {
            out.put("value", org.json.JSONObject.NULL);
            call.resolve(out);
            return;
        }
        try {
            final String[] parts = blob.split(":", -1);
            if (parts.length != 2) throw new IllegalArgumentException("bad_ciphertext");
            final byte[] iv = Base64.decode(parts[0], Base64.NO_WRAP);
            if (iv.length != IV_SIZE) throw new IllegalArgumentException("bad_nonce");
            final byte[] ciphertext = Base64.decode(parts[1], Base64.NO_WRAP);
            final Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(GCM_TAG_BITS, iv));
            // Bind encrypted data to its storage key to prohibit swapping values.
            cipher.updateAAD(key.getBytes(StandardCharsets.UTF_8));
            out.put("value", new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("secure_auth_read_failed");
        }
    }

    @PluginMethod
    public void secureSet(PluginCall call) {
        final String key = validateKey(call);
        if (key == null) return;
        final String value = call.getString("value");
        if (value == null) { call.reject("invalid_secure_auth_value"); return; }
        try {
            final Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey());
            final byte[] iv = cipher.getIV();
            if (iv.length != IV_SIZE) throw new IllegalStateException("bad_nonce");
            cipher.updateAAD(key.getBytes(StandardCharsets.UTF_8));
            final byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            final String blob = Base64.encodeToString(iv, Base64.NO_WRAP)
                    + ":" + Base64.encodeToString(encrypted, Base64.NO_WRAP);
            if (!prefs().edit().putString(key, blob).commit()) throw new IllegalStateException("commit_failed");
            call.resolve();
        } catch (Exception e) {
            call.reject("secure_auth_write_failed");
        }
    }

    @PluginMethod
    public void secureRemove(PluginCall call) {
        final String key = validateKey(call);
        if (key == null) return;
        if (prefs().edit().remove(key).commit()) call.resolve();
        else call.reject("secure_auth_delete_failed");
    }
}
