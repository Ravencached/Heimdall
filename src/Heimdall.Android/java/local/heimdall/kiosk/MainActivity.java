package local.heimdall.kiosk;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.EditText;
import android.text.InputType;
import android.view.WindowManager;

public final class MainActivity extends Activity {
    private static final int BACKGROUND = 0xff020706;
    private Uri origin;
    private String dashboard;
    private WebView browser;
    private TextView retry;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        if (getPackageName().equals("local.heimdall.releasecheck")) WebView.setWebContentsDebuggingEnabled(true);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        String saved = getPreferences(MODE_PRIVATE).getString("origin", "");
        if (saved.isEmpty()) { configure(); return; }
        openDashboard(saved);
    }

    private void configure() {
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine(true);
        input.setHint("https://192.168.1.100:8443");
        input.setText(getPreferences(MODE_PRIVATE).getString("origin", ""));
        final AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Connect Heimdall")
            .setMessage("Enter the workstation HTTPS address from Windows Setup. Install its CA certificate first. Long-press a blank dashboard area to change workstations.")
            .setView(input).setPositiveButton("Connect", null).setNegativeButton("Cancel", (d,w) -> finish()).create();
        dialog.setOnShowListener(d -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            try {
                Uri candidate = Uri.parse(input.getText().toString().trim());
                if (!"https".equals(candidate.getScheme()) || candidate.getHost() == null
                    || candidate.getUserInfo() != null || candidate.getQuery() != null || candidate.getFragment() != null
                    || (candidate.getPath() != null && !candidate.getPath().isEmpty() && !"/".equals(candidate.getPath()))
                    || candidate.getPort() == 0 || candidate.getPort() > 65535) throw new IllegalArgumentException();
                String address = candidate.buildUpon().path("").build().toString();
                String previous = getPreferences(MODE_PRIVATE).getString("origin", "");
                if (!address.equals(previous)) {
                    CookieManager.getInstance().removeAllCookies(null);
                    CookieManager.getInstance().flush();
                    android.webkit.WebStorage.getInstance().deleteAllData();
                }
                getPreferences(MODE_PRIVATE).edit().putString("origin", address).apply();
                dialog.dismiss();
                if (browser != null) { browser.stopLoading(); browser.destroy(); }
                openDashboard(address);
            } catch (IllegalArgumentException error) { input.setError("Use only an HTTPS address and optional port, without a path or login."); }
        }));
        dialog.show();
    }

    private void openDashboard(String address) {
        origin = Uri.parse(address);
        dashboard = origin.buildUpon().appendQueryParameter("display", "immersive").build().toString();

        browser = new WebView(this);
        browser.setBackgroundColor(BACKGROUND);
        browser.setOverScrollMode(View.OVER_SCROLL_NEVER);
        browser.setOnLongClickListener(view -> {
            WebView.HitTestResult hit = browser.getHitTestResult();
            if (hit == null || hit.getType() == WebView.HitTestResult.UNKNOWN_TYPE) { configure(); return true; }
            return false;
        });
        browser.getSettings().setJavaScriptEnabled(true);
        browser.getSettings().setDomStorageEnabled(true);
        browser.getSettings().setMediaPlaybackRequiresUserGesture(false);
        browser.getSettings().setAllowFileAccess(false);
        browser.getSettings().setAllowContentAccess(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(browser, false);
        browser.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri requested = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture()
                    && "https://ko-fi.com/ravencache".equals(requested.toString())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, requested)); }
                    catch (ActivityNotFoundException error) {
                        Toast.makeText(MainActivity.this, "Open ko-fi.com/ravencache in your browser", Toast.LENGTH_LONG).show();
                    }
                    return true;
                }
                return !"https".equals(requested.getScheme()) || !origin.getHost().equalsIgnoreCase(requested.getHost())
                    || port(origin) != port(requested) || requested.getUserInfo() != null;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) retry.setVisibility(View.VISIBLE);
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                retry.setVisibility(View.VISIBLE);
            }
        });

        retry = new TextView(this);
        retry.setText("Heimdall is unreachable. Tap to retry. Long-press to change address. Check Wi-Fi, certificate trust and tablet time.");
        retry.setOnLongClickListener(view -> { configure(); return true; });
        retry.setGravity(Gravity.CENTER);
        retry.setTextSize(18);
        retry.setTextColor(Color.rgb(184, 223, 200));
        retry.setBackgroundColor(BACKGROUND);
        retry.setVisibility(View.GONE);
        retry.setOnClickListener(view -> {
            retry.setVisibility(View.GONE);
            browser.loadUrl(dashboard);
        });

        FrameLayout content = new FrameLayout(this);
        content.addView(browser, new FrameLayout.LayoutParams(-1, -1));
        content.addView(retry, new FrameLayout.LayoutParams(-1, -1));
        setContentView(content);
        immersive();
        browser.loadUrl(dashboard);
    }

    @Override
    protected void onResume() {
        super.onResume();
        immersive();
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    private static int port(Uri uri) { return uri.getPort() == -1 ? 443 : uri.getPort(); }

    @Override protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override protected void onDestroy() {
        if (browser != null) { browser.stopLoading(); browser.destroy(); }
        super.onDestroy();
    }
}
