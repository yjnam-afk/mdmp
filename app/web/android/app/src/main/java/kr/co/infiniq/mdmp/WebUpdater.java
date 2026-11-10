package kr.co.infiniq.mdmp;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Replaces the app's web screens without reinstalling the APK.
 *
 * The web layer asks /_offline/update once it is running. A newer bundle is downloaded file by file,
 * verified, and only applied at the next launch, so screens never change while someone is writing.
 * A bundle runs on trial until the page reports /_offline/booted; if it never does, the previous
 * screens come back and that version is not tried again.
 */
final class WebUpdater {
    private static final String CAP_PREFS = "CapWebViewSettings";
    private static final String CAP_PATH = "serverBasePath";
    private static final String PREFS = "mdmpWebUpdate";
    private static final String STAMP = "apkStamp";
    private static final String GOOD = "good";
    private static final String GOOD_V = "goodVersion";
    private static final String PENDING = "pending";
    private static final String PENDING_V = "pendingVersion";
    private static final String TRIAL = "trial";
    private static final String TRIAL_V = "trialVersion";
    private static final String BAD_V = "badVersion";
    private static final String ASSET_ROOT = "public/";
    private static final String MANIFEST = "bundle.json";
    private static final String HEX = "0123456789abcdef";

    private final Context context;
    private final SharedPreferences prefs;
    private final AtomicBoolean busy = new AtomicBoolean(false);

    WebUpdater(Context context) {
        this.context = context;
        this.prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private File bundlesDir() {
        return new File(context.getFilesDir(), "bundles");
    }

    private void setActivePath(String path) {
        context.getSharedPreferences(CAP_PREFS, Context.MODE_PRIVATE).edit().putString(CAP_PATH, path == null ? "" : path).commit();
    }

    /** Decides which screens this launch uses. Runs before the WebView is created. */
    void beforeStart() {
        long stamp = apkStamp();
        if (prefs.getLong(STAMP, -1) != stamp) {
            // A newly installed APK brings its own screens; bundles downloaded for the old one no longer apply.
            prefs.edit().clear().putLong(STAMP, stamp).commit();
            setActivePath(null);
            deleteTree(bundlesDir());
            return;
        }
        if (prefs.getString(TRIAL, null) != null) rollback();
        String pending = prefs.getString(PENDING, null);
        if (pending != null && new File(pending, "index.html").isFile()) {
            prefs.edit()
                .putString(TRIAL, pending)
                .putString(TRIAL_V, prefs.getString(PENDING_V, null))
                .remove(PENDING)
                .remove(PENDING_V)
                .commit();
            setActivePath(pending);
        }
    }

    boolean onTrial() {
        return prefs.getString(TRIAL, null) != null;
    }

    /** The trial never confirmed: go back to the last screens that worked. Returns their path, or null for the APK's own. */
    String rollback() {
        String good = prefs.getString(GOOD, null);
        String failed = prefs.getString(TRIAL, null);
        prefs.edit().putString(BAD_V, prefs.getString(TRIAL_V, null)).remove(TRIAL).remove(TRIAL_V).commit();
        setActivePath(good);
        if (failed != null && !failed.equals(good)) deleteTree(new File(failed));
        return good;
    }

    private void confirm() {
        String trial = prefs.getString(TRIAL, null);
        if (trial == null) return;
        prefs.edit().putString(GOOD, trial).putString(GOOD_V, prefs.getString(TRIAL_V, null)).remove(TRIAL).remove(TRIAL_V).commit();
        String pending = prefs.getString(PENDING, null);
        File[] all = bundlesDir().listFiles();
        if (all == null) return;
        for (File f : all) {
            if (!f.getPath().equals(trial) && !f.getPath().equals(pending)) deleteTree(f);
        }
    }

    WebResourceResponse handle(WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (!"localhost".equals(uri.getHost())) return null;
        List<String> p = uri.getPathSegments();
        if (p.size() != 2 || !"_offline".equals(p.get(0))) return null;
        if ("booted".equals(p.get(1))) {
            confirm();
            return json("{\"ok\":true}");
        }
        if ("update".equals(p.get(1))) {
            String server = uri.getQueryParameter("server");
            if (server == null || !server.startsWith("http")) return json(state("failed"));
            if (!busy.compareAndSet(false, true)) return json(state("busy"));
            try {
                return json(update(server));
            } finally {
                busy.set(false);
            }
        }
        return null;
    }

    private String update(String server) {
        File tmp = null;
        try {
            JSONObject remote = new JSONObject(new String(download(server + "/" + MANIFEST, 15000), StandardCharsets.UTF_8));
            String version = remote.getString("version");
            if (!version.matches("[0-9a-f]{8,64}")) return state("failed");
            if (version.equals(currentVersion())) return state("current");
            if (version.equals(prefs.getString(BAD_V, null))) return state("bad");
            if (remote.optInt("minNative", 1) > versionCode()) return state("needs-apk");

            tmp = new File(bundlesDir(), version + ".tmp");
            deleteTree(tmp);
            JSONArray files = remote.getJSONArray("files");
            for (int i = 0; i < files.length(); i++) {
                JSONObject f = files.getJSONObject(i);
                String path = f.getString("path");
                if (path.startsWith("/") || path.contains("..") || path.contains("\\")) throw new IOException("bad path");
                File dest = new File(tmp, path);
                File parent = dest.getParentFile();
                if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("mkdirs");
                if (!copyLocal(path, dest, f.getString("sha256"))) {
                    byte[] b = download(server + "/" + encode(path), 60000);
                    if (!f.getString("sha256").equals(sha256(b))) throw new IOException("hash mismatch " + path);
                    try (OutputStream out = new FileOutputStream(dest)) {
                        out.write(b);
                    }
                }
            }
            if (!new File(tmp, "index.html").isFile()) throw new IOException("no index.html");
            File finalDir = new File(bundlesDir(), version);
            deleteTree(finalDir);
            if (!tmp.renameTo(finalDir)) throw new IOException("rename");
            prefs.edit().putString(PENDING, finalDir.getPath()).putString(PENDING_V, version).commit();
            return new JSONObject().put("state", "ready").put("version", version).toString();
        } catch (IOException | JSONException | RuntimeException e) {
            if (tmp != null) deleteTree(tmp);
            return state("failed");
        }
    }

    /** The version the next launch would show. */
    private String currentVersion() {
        String v = prefs.getString(PENDING_V, null);
        if (v == null) v = prefs.getString(TRIAL_V, null);
        if (v == null) v = prefs.getString(GOOD_V, null);
        if (v != null) return v;
        try (InputStream in = context.getAssets().open(ASSET_ROOT + MANIFEST)) {
            return new JSONObject(new String(readAll(in), StandardCharsets.UTF_8)).getString("version");
        } catch (IOException | JSONException e) {
            return "";
        }
    }

    /** Files that did not change are copied from the current screens instead of downloaded again. */
    private boolean copyLocal(String path, File dest, String sha) {
        String good = prefs.getString(GOOD, null);
        try (InputStream in = good != null ? new FileInputStream(new File(good, path)) : context.getAssets().open(ASSET_ROOT + path)) {
            byte[] b = readAll(in);
            if (!sha.equals(sha256(b))) return false;
            try (OutputStream out = new FileOutputStream(dest)) {
                out.write(b);
            }
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    private static byte[] download(String url, int readTimeout) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(6000);
        c.setReadTimeout(readTimeout);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) {
                return readAll(in);
            }
        } finally {
            c.disconnect();
        }
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        return out.toByteArray();
    }

    private static String sha256(byte[] b) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(b);
            StringBuilder s = new StringBuilder(d.length * 2);
            for (byte x : d) s.append(HEX.charAt((x >> 4) & 15)).append(HEX.charAt(x & 15));
            return s.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String encode(String path) {
        StringBuilder s = new StringBuilder();
        for (String part : path.split("/")) {
            if (s.length() > 0) s.append('/');
            s.append(Uri.encode(part));
        }
        return s.toString();
    }

    private static void deleteTree(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
    }

    private PackageInfo packageInfo() throws android.content.pm.PackageManager.NameNotFoundException {
        return context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
    }

    private long apkStamp() {
        try {
            return packageInfo().lastUpdateTime;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            return 0;
        }
    }

    private long versionCode() {
        try {
            return packageInfo().getLongVersionCode();
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            return 1;
        }
    }

    private static String state(String s) {
        return "{\"state\":\"" + s + "\"}";
    }

    private static WebResourceResponse json(String body) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        return new WebResourceResponse("application/json", null, 200, "OK", h, new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
    }
}
