package kr.co.infiniq.mdmp;

import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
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
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Map tiles for the WebView, so the map keeps working without a network.
 *
 * A tile is looked up in the MBTiles files copied onto the tablet, then in the area cache, then fetched from
 * the map server and kept in the cache. A task's whole operating area is fetched ahead of time (prefetch).
 * Same rules as aetem's terrain mirror (tactical_gis/app/tiles.py): TMS rows in MBTiles, non-image rows
 * ignored, a missing picture tile filled from its nearest ancestor.
 *
 *   /_offline/status                       files present, cached flag, prefetch progress
 *   /_offline/configure?osm=&dem=&sat=&glyphs=   where the map server's tiles are
 *   /_offline/prefetch?bbox=w,s,e,n        keep this area on the tablet
 *   /_offline/tiles/{set}/{z}/{x}/{y}      a tile
 *   /_offline/fonts/{stack}/{range}.pbf    map glyphs
 *
 * Copied files live in Android/data/kr.co.infiniq.mdmp/files/tiles/.
 */
final class OfflineTiles {
    private static final String ROOT = "_offline";
    private static final int TILE_SIZE = 256;
    private static final int MAX_ANCESTOR = 4;
    private static final int MIN_ZOOM = 6;
    private static final int MAX_ZOOM = 15;
    private static final int DEM_MAX_ZOOM = 13;
    private static final int AREA_TILE_LIMIT = 2500;
    private static final int WORKERS = 4;
    private static final long RETRY_AFTER_MS = 15000;
    private static final int DOWN_AFTER_FAILURES = 6;
    private static final int ATTEMPTS = 3;
    private static final long GIVE_UP_AFTER_MS = 45000;
    private static final String PREFETCH_FONT = "Noto Sans Regular";
    private static final Map<String, String> FILES = new LinkedHashMap<>();
    private static final String[] UPSTREAM_KEYS = { "osm", "dem", "sat", "glyphs" };

    static {
        FILES.put("osm", "osm-korea.mbtiles");
        FILES.put("dem", "dem-korea.mbtiles");
        FILES.put("sat", "sat-training.mbtiles");
        FILES.put("forest-korea", "forest-korea.mbtiles");
    }

    private final File packDir;
    private final File fontCache;
    private final SQLiteDatabase cache;
    private final SharedPreferences prefs;
    private final Map<String, SQLiteDatabase> packs = new ConcurrentHashMap<>();
    private final Set<String> started = ConcurrentHashMap.newKeySet();
    private final ExecutorService jobs = Executors.newSingleThreadExecutor();
    private final ExecutorService workers = Executors.newFixedThreadPool(WORKERS);
    private final AtomicInteger total = new AtomicInteger();
    private final AtomicInteger done = new AtomicInteger();
    private final AtomicInteger failed = new AtomicInteger();
    private final AtomicInteger failuresInRow = new AtomicInteger();
    private volatile long downUntil = 0;
    private volatile long downSince = 0;

    OfflineTiles(Context context, File packDir) {
        this.packDir = packDir;
        this.fontCache = new File(context.getFilesDir(), "map-fonts");
        this.prefs = context.getSharedPreferences("mdmpMap", Context.MODE_PRIVATE);
        this.cache = context.openOrCreateDatabase("map-cache.sqlite", Context.MODE_PRIVATE, null);
        cache.enableWriteAheadLogging();
        cache.execSQL("CREATE TABLE IF NOT EXISTS tiles (s TEXT, z INTEGER, x INTEGER, y INTEGER, d BLOB, PRIMARY KEY (s, z, x, y)) WITHOUT ROWID");
    }

    /** The response for an offline request, or null when the request is not ours. */
    WebResourceResponse handle(WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (!"localhost".equals(uri.getHost()) || !"GET".equals(request.getMethod())) return null;
        List<String> p = uri.getPathSegments();
        if (p.isEmpty() || !ROOT.equals(p.get(0))) return null;
        try {
            if (p.size() == 2 && "status".equals(p.get(1))) return status();
            if (p.size() == 2 && "configure".equals(p.get(1))) return configure(uri);
            if (p.size() == 2 && "prefetch".equals(p.get(1))) return prefetch(uri);
            if (p.size() == 6 && "tiles".equals(p.get(1))) return tile(p.get(2), p.get(3), p.get(4), p.get(5));
            if (p.size() == 4 && "fonts".equals(p.get(1))) return font(p.get(2), p.get(3));
        } catch (NumberFormatException | IOException e) {
            return notFound();
        }
        return notFound();
    }

    private WebResourceResponse status() {
        StringBuilder json = new StringBuilder("{");
        for (Map.Entry<String, String> e : FILES.entrySet()) {
            json.append('"').append(e.getKey()).append("\":").append(new File(packDir, e.getValue()).isFile()).append(',');
        }
        String[] fonts = new File(packDir, "fonts").list();
        boolean cached;
        try (Cursor c = cache.rawQuery("SELECT 1 FROM tiles LIMIT 1", null)) {
            cached = c.moveToFirst();
        }
        json.append("\"fonts\":").append(fonts != null && fonts.length > 0)
            .append(",\"cached\":").append(cached)
            .append(",\"job\":{\"total\":").append(total.get())
            .append(",\"done\":").append(done.get())
            .append(",\"failed\":").append(failed.get()).append("}}");
        return ok("application/json", json.toString().getBytes(StandardCharsets.UTF_8), false);
    }

    private WebResourceResponse configure(Uri uri) {
        SharedPreferences.Editor e = prefs.edit();
        for (String k : UPSTREAM_KEYS) {
            String v = uri.getQueryParameter(k);
            if (v != null && v.startsWith("http")) e.putString(k, v);
        }
        e.apply();
        networkOk();
        return ok("application/json", "{\"ok\":true}".getBytes(StandardCharsets.UTF_8), false);
    }

    // ── one tile
    private WebResourceResponse tile(String set, String zs, String xs, String yName) {
        int dot = yName.indexOf('.');
        int z = Integer.parseInt(zs);
        int x = Integer.parseInt(xs);
        int y = Integer.parseInt(dot < 0 ? yName : yName.substring(0, dot));
        if (z < 0 || z > 24) return notFound();
        byte[] blob = local(set, z, x, y);
        if (blob == null) blob = fetchAndKeep(set, z, x, y, new boolean[1]);
        if (blob != null) return ok(mime(blob), blob, true);
        // Elevation is data, not a picture: an enlarged ancestor would give wrong heights.
        if (!"dem".equals(set)) {
            byte[] filled = fromAncestor(set, z, x, y);
            if (filled != null) return ok("image/png", filled, true);
        }
        return notFound();
    }

    private byte[] local(String set, int z, int x, int y) {
        byte[] b = fromPack(set, z, x, y);
        return b != null ? b : fromCache(set, z, x, y);
    }

    private byte[] fromPack(String set, int z, int x, int y) {
        SQLiteDatabase db = openPack(set);
        if (db == null) return null;
        String[] args = { String.valueOf(z), String.valueOf(x), String.valueOf((1 << z) - 1 - y) };
        try (Cursor c = db.rawQuery("SELECT tile_data FROM tiles WHERE zoom_level=? AND tile_column=? AND tile_row=?", args)) {
            if (!c.moveToFirst()) return null;
            byte[] b = c.getBlob(0);
            return isImage(b) ? b : null;
        }
    }

    private byte[] fromCache(String set, int z, int x, int y) {
        String[] args = { set, String.valueOf(z), String.valueOf(x), String.valueOf(y) };
        try (Cursor c = cache.rawQuery("SELECT d FROM tiles WHERE s=? AND z=? AND x=? AND y=?", args)) {
            return c.moveToFirst() ? c.getBlob(0) : null;
        }
    }

    private boolean inCache(String set, int z, int x, int y) {
        String[] args = { set, String.valueOf(z), String.valueOf(x), String.valueOf(y) };
        try (Cursor c = cache.rawQuery("SELECT 1 FROM tiles WHERE s=? AND z=? AND x=? AND y=?", args)) {
            return c.moveToFirst();
        }
    }

    /** err[0] is set when the server could not answer, as opposed to having no such tile. */
    private byte[] fetchAndKeep(String set, int z, int x, int y, boolean[] err) {
        String template = prefs.getString(set, null);
        if (template == null) return null;
        if (System.currentTimeMillis() < downUntil) {
            err[0] = true;
            return null;
        }
        String url = template.replace("{z}", String.valueOf(z)).replace("{x}", String.valueOf(x)).replace("{y}", String.valueOf(y));
        byte[] b = get(url, err);
        if (!isImage(b)) return null;
        ContentValues v = new ContentValues();
        v.put("s", set);
        v.put("z", z);
        v.put("x", x);
        v.put("y", y);
        v.put("d", b);
        cache.insertWithOnConflict("tiles", null, v, SQLiteDatabase.CONFLICT_REPLACE);
        return b;
    }

    /** null when the server has no such tile or could not answer. A few failures in a row mean it is unreachable for now. */
    private byte[] get(String url, boolean[] err) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(4000);
            c.setReadTimeout(20000);
            int code = c.getResponseCode();
            if (code >= 500) {
                err[0] = true;
                networkFailed();
                return null;
            }
            networkOk();
            if (code != 200) return null;
            try (InputStream in = c.getInputStream()) {
                return readAll(in);
            }
        } catch (IOException e) {
            err[0] = true;
            networkFailed();
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private void networkFailed() {
        if (failuresInRow.incrementAndGet() < DOWN_AFTER_FAILURES) return;
        long now = System.currentTimeMillis();
        if (downSince == 0) downSince = now;
        downUntil = now + RETRY_AFTER_MS;
    }

    private void networkOk() {
        failuresInRow.set(0);
        downSince = 0;
        downUntil = 0;
    }

    /** Waits out a short outage; false once the server has been gone too long for this prefetch to continue. */
    private boolean waitForNetwork() {
        while (true) {
            long now = System.currentTimeMillis();
            if (now >= downUntil) return true;
            if (downSince != 0 && now - downSince > GIVE_UP_AFTER_MS) return false;
            try {
                Thread.sleep(Math.min(1000, downUntil - now));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
    }

    private byte[] fromAncestor(String set, int z, int x, int y) {
        for (int dz = 1; dz <= MAX_ANCESTOR && dz <= z; dz++) {
            byte[] parent = local(set, z - dz, x >> dz, y >> dz);
            if (parent == null) continue;
            Bitmap src = BitmapFactory.decodeByteArray(parent, 0, parent.length);
            if (src == null) continue;
            int scale = 1 << dz;
            int w = src.getWidth() / scale;
            int h = src.getHeight() / scale;
            int left = (x & (scale - 1)) * w;
            int top = (y & (scale - 1)) * h;
            Bitmap crop = Bitmap.createBitmap(src, left, top, w, h);
            Bitmap up = Bitmap.createScaledBitmap(crop, TILE_SIZE, TILE_SIZE, true);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            up.compress(Bitmap.CompressFormat.PNG, 100, out);
            return out.toByteArray();
        }
        return null;
    }

    // ── a task's operating area, ahead of time
    private WebResourceResponse prefetch(Uri uri) {
        String bbox = uri.getQueryParameter("bbox");
        String[] v = bbox == null ? new String[0] : bbox.split(",");
        if (v.length != 4) return notFound();
        double w = Double.parseDouble(v[0]), s = Double.parseDouble(v[1]), e = Double.parseDouble(v[2]), n = Double.parseDouble(v[3]);
        if (started.add(bbox)) {
            jobs.execute(() -> {
                runArea(w, s, e, n);
                started.remove(bbox);
            });
        }
        return ok("application/json", "{\"ok\":true}".getBytes(StandardCharsets.UTF_8), false);
    }

    private void runArea(double w, double s, double e, double n) {
        int top = MAX_ZOOM;
        while (top > MIN_ZOOM && count(w, s, e, n, top) > AREA_TILE_LIMIT) top--;
        List<Runnable> tasks = new ArrayList<>();
        for (int z = MIN_ZOOM; z <= top; z++) {
            addSet(tasks, "osm", z, w, s, e, n);
            if (z <= DEM_MAX_ZOOM) addSet(tasks, "dem", z, w, s, e, n);
        }
        for (String range : fontRanges()) {
            tasks.add(() -> {
                for (int attempt = 0; attempt < ATTEMPTS; attempt++) {
                    if (!waitForNetwork() || keepFont(PREFETCH_FONT, range)) return;
                }
            });
        }
        total.addAndGet(tasks.size());
        CountDownLatch latch = new CountDownLatch(tasks.size());
        for (Runnable t : tasks) {
            workers.execute(() -> {
                try {
                    t.run();
                } finally {
                    done.incrementAndGet();
                    latch.countDown();
                }
            });
        }
        try {
            latch.await();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
    }

    private void addSet(List<Runnable> tasks, String set, int z, double w, double s, double e, double n) {
        for (int x = lonToX(w, z); x <= lonToX(e, z); x++) {
            for (int y = latToY(n, z); y <= latToY(s, z); y++) {
                final int tx = x, ty = y;
                tasks.add(() -> {
                    if (fromPack(set, z, tx, ty) != null || inCache(set, z, tx, ty)) return;
                    for (int attempt = 0; attempt < ATTEMPTS; attempt++) {
                        if (!waitForNetwork()) break;
                        boolean[] err = new boolean[1];
                        if (fetchAndKeep(set, z, tx, ty, err) != null || !err[0]) return;
                    }
                    failed.incrementAndGet();
                });
            }
        }
    }

    private static int count(double w, double s, double e, double n, int top) {
        int c = 0;
        for (int z = MIN_ZOOM; z <= top; z++) {
            int tiles = (lonToX(e, z) - lonToX(w, z) + 1) * (latToY(s, z) - latToY(n, z) + 1);
            c += z <= DEM_MAX_ZOOM ? tiles * 2 : tiles;
        }
        return c;
    }

    private static int lonToX(double lon, int z) {
        return (int) Math.floor((lon + 180) / 360 * (1 << z));
    }

    private static int latToY(double lat, int z) {
        double r = Math.toRadians(lat);
        return (int) Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * (1 << z));
    }

    /** Glyph blocks for Latin, punctuation, jamo and every Hangul syllable. */
    private static List<String> fontRanges() {
        List<String> out = new ArrayList<>();
        for (int first : new int[] { 0, 256, 8192, 12288, 12544, 65280 }) out.add(first + "-" + (first + 255));
        for (int b = 172; b <= 215; b++) out.add((b * 256) + "-" + (b * 256 + 255));
        return out;
    }

    // ── glyphs
    private WebResourceResponse font(String stack, String name) throws IOException {
        if (stack.contains("..") || stack.contains("/") || name.contains("..") || name.contains("/")) return notFound();
        File packed = new File(new File(new File(packDir, "fonts"), stack), name);
        if (packed.isFile()) return ok("application/x-protobuf", readFile(packed), true);
        String range = name.endsWith(".pbf") ? name.substring(0, name.length() - 4) : name;
        keepFont(stack, range);
        File kept = new File(new File(fontCache, stack), range + ".pbf");
        return kept.isFile() ? ok("application/x-protobuf", readFile(kept), true) : notFound();
    }

    /** True when the glyphs are on the tablet afterwards. */
    private boolean keepFont(String stack, String range) {
        File dest = new File(new File(fontCache, stack), range + ".pbf");
        if (dest.isFile()) return true;
        String template = prefs.getString("glyphs", null);
        if (template == null || System.currentTimeMillis() < downUntil) return false;
        byte[] b = get(template.replace("{fontstack}", Uri.encode(stack)).replace("{range}", range), new boolean[1]);
        if (b == null) return false;
        File parent = dest.getParentFile();
        if (parent != null) parent.mkdirs();
        File tmp = new File(dest.getPath() + "." + Thread.currentThread().getId());
        try (OutputStream out = new FileOutputStream(tmp)) {
            out.write(b);
        } catch (IOException e) {
            tmp.delete();
            return false;
        }
        if (!tmp.renameTo(dest)) tmp.delete();
        return dest.isFile();
    }

    private SQLiteDatabase openPack(String set) {
        SQLiteDatabase db = packs.get(set);
        if (db != null) return db;
        String name = FILES.get(set);
        if (name == null) return null;
        File f = new File(packDir, name);
        if (!f.isFile()) return null;
        db = SQLiteDatabase.openDatabase(f.getPath(), null, SQLiteDatabase.OPEN_READONLY | SQLiteDatabase.NO_LOCALIZED_COLLATORS);
        packs.put(set, db);
        return db;
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        return out.toByteArray();
    }

    private static byte[] readFile(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            return readAll(in);
        }
    }

    /** A source that reports an error as HTTP 200 + XML leaves that XML stored as a tile. */
    private static boolean isImage(byte[] b) {
        if (b == null || b.length < 4) return false;
        boolean png = (b[0] & 0xFF) == 0x89 && b[1] == 'P';
        boolean jpeg = (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8;
        boolean webp = b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F';
        return png || jpeg || webp;
    }

    private static String mime(byte[] b) {
        if ((b[0] & 0xFF) == 0xFF) return "image/jpeg";
        return b[0] == 'R' ? "image/webp" : "image/png";
    }

    private static Map<String, String> headers(boolean cache) {
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "*");
        h.put("Cache-Control", cache ? "public, max-age=86400" : "no-store");
        return h;
    }

    private static WebResourceResponse ok(String mime, byte[] body, boolean cache) {
        return new WebResourceResponse(mime, null, 200, "OK", headers(cache), new ByteArrayInputStream(body));
    }

    private static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", null, 404, "Not Found", headers(false), new ByteArrayInputStream(new byte[0]));
    }
}
