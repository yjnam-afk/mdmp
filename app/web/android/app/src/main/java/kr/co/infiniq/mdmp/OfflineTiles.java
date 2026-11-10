package kr.co.infiniq.mdmp;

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
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Serves map tiles from MBTiles files copied onto the tablet, so the map works without a network.
 * Same files and same rules as aetem's terrain mirror (tactical_gis/app/tiles.py): TMS rows, corrupt
 * (non-image) rows ignored, a missing tile filled from its nearest ancestor.
 *
 *   http://localhost/_offline/status                   which files are present
 *   http://localhost/_offline/tiles/{set}/{z}/{x}/{y}  a tile
 *   http://localhost/_offline/fonts/{stack}/{range}.pbf  map glyphs
 *
 * Files live in Android/data/kr.co.infiniq.mdmp/files/tiles/ (copied over USB or adb).
 */
final class OfflineTiles {
    private static final String ROOT = "_offline";
    private static final int TILE_SIZE = 256;
    private static final int MAX_ANCESTOR = 4;
    private static final Map<String, String> FILES = new LinkedHashMap<>();

    static {
        FILES.put("osm", "osm-korea.mbtiles");
        FILES.put("dem", "dem-korea.mbtiles");
        FILES.put("sat", "sat-training.mbtiles");
        FILES.put("forest-korea", "forest-korea.mbtiles");
    }

    private final File dir;
    private final Map<String, SQLiteDatabase> dbs = new ConcurrentHashMap<>();

    OfflineTiles(File dir) {
        this.dir = dir;
    }

    /** The response for an offline request, or null when the request is not ours. */
    WebResourceResponse handle(WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (!"localhost".equals(uri.getHost()) || !"GET".equals(request.getMethod())) return null;
        List<String> p = uri.getPathSegments();
        if (p.isEmpty() || !ROOT.equals(p.get(0))) return null;
        try {
            if (p.size() == 2 && "status".equals(p.get(1))) return status();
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
            json.append('"').append(e.getKey()).append("\":").append(new File(dir, e.getValue()).isFile()).append(',');
        }
        String[] fonts = new File(dir, "fonts").list();
        json.append("\"fonts\":").append(fonts != null && fonts.length > 0).append('}');
        return ok("application/json", json.toString().getBytes(StandardCharsets.UTF_8), false);
    }

    private WebResourceResponse tile(String set, String zs, String xs, String yName) {
        int dot = yName.indexOf('.');
        int z = Integer.parseInt(zs);
        int x = Integer.parseInt(xs);
        int y = Integer.parseInt(dot < 0 ? yName : yName.substring(0, dot));
        SQLiteDatabase db = open(set);
        if (db == null || z < 0 || z > 24) return notFound();
        byte[] blob = read(db, z, x, y);
        if (blob != null) return ok(mime(blob), blob, true);
        // Elevation is data, not a picture: an enlarged ancestor would give wrong heights.
        if (!"dem".equals(set)) {
            byte[] filled = fromAncestor(db, z, x, y);
            if (filled != null) return ok("image/png", filled, true);
        }
        return notFound();
    }

    private byte[] read(SQLiteDatabase db, int z, int x, int y) {
        int tmsY = (1 << z) - 1 - y;
        String[] args = { String.valueOf(z), String.valueOf(x), String.valueOf(tmsY) };
        try (Cursor c = db.rawQuery("SELECT tile_data FROM tiles WHERE zoom_level=? AND tile_column=? AND tile_row=?", args)) {
            if (!c.moveToFirst()) return null;
            byte[] b = c.getBlob(0);
            return isImage(b) ? b : null;
        }
    }

    private byte[] fromAncestor(SQLiteDatabase db, int z, int x, int y) {
        for (int dz = 1; dz <= MAX_ANCESTOR && dz <= z; dz++) {
            byte[] parent = read(db, z - dz, x >> dz, y >> dz);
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

    private WebResourceResponse font(String stack, String range) throws IOException {
        if (stack.contains("..") || stack.contains("/") || range.contains("..") || range.contains("/")) return notFound();
        File f = new File(new File(new File(dir, "fonts"), stack), range);
        if (!f.isFile()) return notFound();
        byte[] b = new byte[(int) f.length()];
        try (FileInputStream in = new FileInputStream(f)) {
            int off = 0;
            while (off < b.length) {
                int n = in.read(b, off, b.length - off);
                if (n < 0) break;
                off += n;
            }
        }
        return ok("application/x-protobuf", b, true);
    }

    private SQLiteDatabase open(String set) {
        SQLiteDatabase db = dbs.get(set);
        if (db != null) return db;
        String name = FILES.get(set);
        if (name == null) return null;
        File f = new File(dir, name);
        if (!f.isFile()) return null;
        db = SQLiteDatabase.openDatabase(f.getPath(), null, SQLiteDatabase.OPEN_READONLY | SQLiteDatabase.NO_LOCALIZED_COLLATORS);
        dbs.put(set, db);
        return db;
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
