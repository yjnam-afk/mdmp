package kr.co.infiniq.mdmp;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.File;

public class MainActivity extends BridgeActivity {
    private static final int BAR_COLOR = 0xFF1F2A24;
    private static final long TRIAL_MS = 25000;

    private WebUpdater updater;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Chooses this launch's web screens; has to happen before the WebView reads its start path.
        updater = new WebUpdater(this);
        updater.beforeStart();
        super.onCreate(savedInstanceState);
        // Android 15+ draws apps under the system bars. The screens are laid out for the whole WebView,
        // so the WebView is kept inside the bars (and above the on-screen keyboard).
        View root = findViewById(android.R.id.content);
        root.setBackgroundColor(BAR_COLOR);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightStatusBars(false);
        bars.setAppearanceLightNavigationBars(false);

        // Requests for copied map tiles and for screen updates are answered here, before they reach the network.
        File base = getExternalFilesDir(null);
        OfflineTiles tiles = new OfflineTiles(this, new File(base != null ? base : getFilesDir(), "tiles"));
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse r = updater.handle(request);
                if (r == null) r = tiles.handle(request);
                return r != null ? r : super.shouldInterceptRequest(view, request);
            }
        });

        // New screens that do not report in time are replaced by the previous ones without waiting for a relaunch.
        if (updater.onTrial()) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (!updater.onTrial()) return;
                String good = updater.rollback();
                if (good != null) bridge.setServerBasePath(good);
                else bridge.setServerAssetPath("public");
            }, TRIAL_MS);
        }
    }
}
