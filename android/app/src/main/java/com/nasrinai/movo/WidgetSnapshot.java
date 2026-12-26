package com.nasrinai.movo;

import android.app.KeyguardManager;
import android.content.Context;
import android.os.UserManager;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** A single active projection lives in credential-protected, backup-excluded storage.
 * The launcher only receives redacted, or explicitly authorized, display values.
 */
final class WidgetSnapshot {
    private static final String ALIAS = "movo.publicCards.v1";
    private static final String AES = "AES/GCM/NoPadding";
    private static final int LIMIT = 49152;
    final long issued;
    final long expires;
    final Map<String, JSONObject> cards = new HashMap<>();

    WidgetSnapshot(String packet, long now) throws Exception {
        if (packet == null || packet.length() > LIMIT) throw new IOException();
        JSONObject document = new JSONObject(packet);
        if (document.length() != 4 || document.getInt("version") != 1) throw new IOException();
        issued = document.getLong("issued");
        expires = document.getLong("expires");
        if (!WidgetCard.current(issued, expires, now)) throw new IOException();
        JSONArray rows = document.getJSONArray("rows");
        if (rows.length() == 0 || rows.length() > WidgetCard.KEYS.size()) throw new IOException();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.getJSONObject(i);
            String key = row.getString("key");
            if (!WidgetCard.KEYS.contains(key) || cards.containsKey(key) ||
                !WidgetCard.SIGNS.contains(row.getString("sign")) ||
                !WidgetCard.safeText(row.getString("title"), 80) ||
                !Arrays.asList("leaf","sky","berry","clay").contains(row.getString("accent")) ||
                !Arrays.asList("system","light","dark","tinted","transparent").contains(row.getString("theme")) ||
                !Arrays.asList("bars","line","tiles").contains(row.getString("style")) ||
                !(row.get("hidden") instanceof Boolean)) throw new IOException();
            if (row.getBoolean("hidden")) {
                if (row.length() != 7) throw new IOException();
            } else {
                if (row.length() != 14 || !WidgetCard.safeText(row.getString("primary"), 54) ||
                    !(row.get("estimate") instanceof Boolean) || !(row.get("garden") instanceof Boolean) ||
                    !Arrays.asList("umbrella","rest").contains(row.getString("pose"))) throw new IOException();
                String secondary = row.getString("secondary"), detail = row.getString("detail");
                if ((!secondary.isEmpty() && !WidgetCard.safeText(secondary, 54)) ||
                    (!detail.isEmpty() && !WidgetCard.safeText(detail, 94))) throw new IOException();
                JSONArray values = row.getJSONArray("points");
                if (values.length() > 90) throw new IOException();
                for (int n = 0; n < values.length(); n++) {
                    Object value = values.get(n);
                    if (!(value instanceof Integer) || ((int)value) < 0 || ((int)value) > 100) throw new IOException();
                }
            }
            cards.put(key, row);
        }
    }

    private static AtomicFile file(Context c) {
        return new AtomicFile(new File(c.getNoBackupFilesDir(), "movo-cards-v1"));
    }

    private static SecretKey key(boolean create) throws Exception {
        KeyStore vault = KeyStore.getInstance("AndroidKeyStore");
        vault.load(null);
        if (vault.containsAlias(ALIAS)) return (SecretKey)vault.getKey(ALIAS, null);
        if (!create) throw new IOException();
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    static boolean unlocked(Context context) {
        UserManager users = context.getSystemService(UserManager.class);
        KeyguardManager screen = context.getSystemService(KeyguardManager.class);
        return users != null && users.isUserUnlocked() && screen != null && !screen.isDeviceLocked();
    }

    static synchronized void save(Context context, String packet) throws Exception {
        if (!unlocked(context)) throw new IOException();
        new WidgetSnapshot(packet, System.currentTimeMillis());
        byte[] input = packet.getBytes(StandardCharsets.UTF_8);
        if (input.length > LIMIT) throw new IOException();
        Cipher cipher = Cipher.getInstance(AES);
        cipher.init(Cipher.ENCRYPT_MODE, key(true));
        byte[] data = cipher.doFinal(input), iv = cipher.getIV();
        if (iv.length != 12) throw new IOException();
        AtomicFile out = file(context);
        FileOutputStream stream = out.startWrite();
        try {
            stream.write(iv);
            stream.write(data);
            out.finishWrite(stream);
        } catch (Exception failure) {
            out.failWrite(stream);
            throw failure;
        }
    }

    static synchronized WidgetSnapshot load(Context context) {
        try {
            if (!unlocked(context)) return null;
            AtomicFile store = file(context);
            if (!store.getBaseFile().exists() || store.getBaseFile().length() > LIMIT + 28L) return null;
            byte[] bytes = store.readFully();
            if (bytes.length < 29 || bytes.length > LIMIT + 28) throw new IOException();
            Cipher cipher = Cipher.getInstance(AES);
            cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(128, bytes, 0, 12));
            byte[] data = cipher.doFinal(bytes, 12, bytes.length-12);
            return new WidgetSnapshot(new String(data,StandardCharsets.UTF_8), System.currentTimeMillis());
        } catch (Exception unavailable) {
            return null;
        }
    }

    static synchronized void clear(Context context) throws IOException {
        AtomicFile file = file(context);
        file.delete();
        if (file.getBaseFile().exists()) throw new IOException();
    }
}
