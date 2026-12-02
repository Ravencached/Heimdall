package local.heimdall.kiosk;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.os.Build;
import android.content.res.Configuration;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.webkit.JavascriptInterface;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Button;
import android.text.InputType;
import android.view.WindowManager;

public final class MainActivity extends Activity {
    private static final int BACKGROUND = 0xff020706;
    private Uri origin;
    private String dashboard;
    private WebView browser;
    private TextView retry;
    private ValueCallback<Uri[]> frameCallback;
    private static final int FRAME_FILE = 1207;
    private static final int EXPORT_PACK = 1208;
    private boolean choosingPack;
    private String pendingPack;
    private boolean splashActive;
    private static final int SCAN_LINK = 1209, QR_IMAGE = 1210;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        if (getPackageName().equals("local.heimdall.releasecheck")) WebView.setWebContentsDebuggingEnabled(true);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, () -> navigateBack());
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
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        int padding = (int)(20 * getResources().getDisplayMetrics().density);
        form.setPadding(padding, 0, padding, 0);
        form.addView(input);
        Button help = new Button(this);
        help.setText("Setup, privacy & support");
        help.setOnClickListener(v -> showHelp());
        form.addView(help);
        Button rendering = new Button(this);
        rendering.setText("Display compatibility");
        rendering.setOnClickListener(v -> configureRendering());
        form.addView(rendering);
        final AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Connect Heimdall")
            .setMessage("Enter the workstation HTTPS address from Windows Setup. Install its CA certificate first. Long-press a blank dashboard area to change workstations.")
            .setView(form).setPositiveButton("Connect", null).setNeutralButton("Scan PC QR", (d,w) -> chooseLinkSource())
            .setNegativeButton("Cancel", (d,w) -> { if(browser==null)finish(); }).create();
        dialog.setOnShowListener(d -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            try {
                if(input.getText().toString().contains("#heimdall=")) {
                    LinkOffer.parse(input.getText().toString().trim(),System.currentTimeMillis());
                    dialog.dismiss();showLinkOffer(input.getText().toString().trim());return;
                }
                Uri candidate = Uri.parse(input.getText().toString().trim());
                if (!"https".equals(candidate.getScheme()) || candidate.getHost() == null
                    || candidate.getUserInfo() != null || candidate.getQuery() != null || candidate.getFragment() != null
                    || (candidate.getPath() != null && !candidate.getPath().isEmpty() && !"/".equals(candidate.getPath()))
                    || candidate.getPort() == 0 || candidate.getPort() > 65535) throw new IllegalArgumentException();
                String address = candidate.buildUpon().path("").build().toString();
                String previous = getPreferences(MODE_PRIVATE).getString("origin", "");
                // First-run migration from the original fixed-origin launcher retains
                // its origin-scoped pairing. Explicit workstation changes still clear it.
                if (!previous.isEmpty() && !address.equals(previous)) {
                    CookieManager.getInstance().removeAllCookies(null);
                    CookieManager.getInstance().flush();
                    android.webkit.WebStorage.getInstance().deleteAllData();
                }
                getPreferences(MODE_PRIVATE).edit().putString("origin", address).apply();
                dialog.dismiss();
                if (browser != null) { browser.stopLoading(); browser.destroy(); }
                openDashboard(address);
            } catch (Exception error) { input.setError("Use an HTTPS address without a path/login, or a fresh Heimdall linking QR."); }
        }));
        dialog.show();
    }

    private void openDashboard(String address) {
        openDashboard(address, null);
    }
    private void openDashboard(String address, String fragment) {
        origin = Uri.parse(address);
        dashboard = origin.buildUpon().appendQueryParameter("display", "immersive").encodedFragment(fragment).build().toString();

        browser = new WebView(this);
        splashActive = false;
        applyRendering();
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
        browser.addJavascriptInterface(new Object() {
            @JavascriptInterface public void splashPlayback(boolean active) {
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed() || browser == null || browser.getUrl() == null || origin == null) return;
                    Uri current = Uri.parse(browser.getUrl());
                    if (!"https".equals(current.getScheme()) || !origin.getHost().equalsIgnoreCase(current.getHost()) || port(current) != port(origin)) return;
                    splashActive = active;
                    applyRendering();
                });
            }
            @JavascriptInterface public void exportPack(String content) {
                if (content == null || content.length() > 1100000) return;
                try {
                    org.json.JSONObject pack = new org.json.JSONObject(content);
                    if (!"heimdall-appearance".equals(pack.optString("format")) || pack.optInt("version") != 1
                        || pack.length() != 4 || !pack.has("theme") || !pack.has("layout")) return;
                } catch (Exception invalid) { return; }
                runOnUiThread(() -> {
                    if (browser == null || pendingPack != null || browser.getUrl() == null) return;
                    Uri current = Uri.parse(browser.getUrl());
                    if (!"https".equals(current.getScheme()) || !origin.getHost().equalsIgnoreCase(current.getHost()) || port(current) != port(origin)) return;
                    pendingPack = content;
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json").putExtra(Intent.EXTRA_TITLE, "Heimdall-appearance.json");
                    try { startActivityForResult(intent, EXPORT_PACK); }
                    catch (ActivityNotFoundException error) { pendingPack = null; Toast.makeText(MainActivity.this, "No document saver is available", Toast.LENGTH_LONG).show(); }
                });
            }
        }, "HeimdallAppearance");
        CookieManager.getInstance().setAcceptThirdPartyCookies(browser, false);
        browser.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (frameCallback != null) frameCallback.onReceiveValue(null);
                frameCallback = callback;
                if (params.getMode() != FileChooserParams.MODE_OPEN || params.isCaptureEnabled()) {
                    frameCallback.onReceiveValue(null); frameCallback = null; return true;
                }
                try {
                    Intent intent = params.createIntent();
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    choosingPack = false;
                    for (String group : params.getAcceptTypes()) for (String type : group.split(","))
                        if ("application/json".equals(type.trim()) || ".json".equals(type.trim())) choosingPack = true;
                    // Older document providers do not consistently classify .json.
                    // Packs are bounded here and schema-validated in the client.
                    intent.setType(choosingPack ? "*/*" : "image/*");
                    if (choosingPack) intent.removeExtra(Intent.EXTRA_MIME_TYPES);
                    startActivityForResult(intent, FRAME_FILE);
                } catch (ActivityNotFoundException error) {
                    frameCallback.onReceiveValue(null); frameCallback = null;
                    Toast.makeText(MainActivity.this, "No image picker is available on this device", Toast.LENGTH_LONG).show();
                }
                return true;
            }
        });
        browser.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri requested = request.getUrl();
                if (request.isForMainFrame() && request.hasGesture() && "mailto:Dev@ravencache.dev".equals(requested.toString())) {
                    try { startActivity(new Intent(Intent.ACTION_SENDTO, requested)); }
                    catch (ActivityNotFoundException error) { Toast.makeText(MainActivity.this, "Email Dev@ravencache.dev for bugs and feature requests", Toast.LENGTH_LONG).show(); }
                    return true;
                }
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
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            content.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.displayCutout() | WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
            content.requestApplyInsets();
        }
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
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
            return;
        }
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        immersive();
        if (browser != null) browser.requestApplyInsets();
    }

    private void navigateBack() {
        if (browser != null && browser.canGoBack()) browser.goBack();
        else finish();
    }

    @Override public void onBackPressed() { navigateBack(); }

    private void showHelp() {
        new AlertDialog.Builder(this).setTitle("Heimdall · Ravencache")
            .setMessage("Requires the free Heimdall Windows companion on your own PC and a reachable network. Install the PC's certificate on this device, then enter its HTTPS address or scan its linking QR. Pairing requires a code generated on that PC. No developer account or subscription is required.\n\nPhones support portrait and landscape; rotate your device to choose. Long-press blank dashboard space to change PCs.\n\nPrivacy: camera access is optional and used only while scanning a QR. Camera frames are decoded on-device, not uploaded or saved. The app stores your PC address and origin-scoped pairing cookies, plus dashboard preferences. Telemetry and requested controls pass directly between this device and your chosen PC. There are no advertising or analytics SDKs in this launcher.\n\nTo remove local data, clear this app's storage in Android Settings. Revoke paired devices in Windows Setup to remove their access. Uninstalling the Android app does not delete the Windows companion's settings.\n\nSupport and feature requests: Dev@ravencache.dev\nSource and Windows download: github.com/Ravencached/Heimdall")
            .setPositiveButton("Close", null).show();
    }

    private static int port(Uri uri) { return uri.getPort() == -1 ? 443 : uri.getPort(); }

    private void applyRendering() {
        String mode = getPreferences(MODE_PRIVATE).getString("renderMode", "auto");
        boolean legacyFire = Build.VERSION.SDK_INT <= 28 && ("amzn".equalsIgnoreCase(Build.MANUFACTURER) || "amazon".equalsIgnoreCase(Build.MANUFACTURER));
        boolean software = "software".equals(mode) || ("auto".equals(mode) && legacyFire);
        if (browser != null) browser.setLayerType(software && !splashActive ? View.LAYER_TYPE_SOFTWARE : View.LAYER_TYPE_NONE, null);
    }

    private void configureRendering() {
        String[] modes = {"auto", "software", "hardware"};
        String saved = getPreferences(MODE_PRIVATE).getString("renderMode", "auto");
        final int[] selected = {"software".equals(saved) ? 1 : "hardware".equals(saved) ? 2 : 0};
        new AlertDialog.Builder(this).setTitle("Display compatibility")
            .setSingleChoiceItems(new String[]{"Automatic — compatibility on older Fire tablets", "Compatibility — software drawing", "Standard — hardware acceleration"}, selected[0], (dialog, which) -> selected[0] = which)
            .setPositiveButton("Apply", (dialog, which) -> {
                getPreferences(MODE_PRIVATE).edit().putString("renderMode", modes[selected[0]]).apply();
                applyRendering();
            }).setNegativeButton("Cancel", null).show();
    }

    @Override protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override protected void onDestroy() {
        if (frameCallback != null) { frameCallback.onReceiveValue(null); frameCallback = null; }
        pendingPack = null;
        if (browser != null) { browser.stopLoading(); browser.destroy(); }
        super.onDestroy();
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if(request == SCAN_LINK || request == QR_IMAGE) {
            if(result != RESULT_OK || data == null) { if(browser==null)configure();return; }
            if(request == SCAN_LINK) { showLinkOffer(data.getStringExtra("link"));return; }
            Uri selected=data.getData();
            if(selected==null || !"content".equals(selected.getScheme()) || selected.getAuthority()==null
                || selected.getAuthority().startsWith(getPackageName()) || selected.getUserInfo()!=null
                || checkUriPermission(selected,android.os.Process.myPid(),android.os.Process.myUid(),Intent.FLAG_GRANT_READ_URI_PERMISSION)!=PackageManager.PERMISSION_GRANTED) {
                Toast.makeText(this,"Choose a local QR image",Toast.LENGTH_LONG).show();if(browser==null)configure();return;
            }
            new Thread(() -> {
                try(java.io.InputStream input=getContentResolver().openInputStream(selected)) {
                    java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();byte[] buffer=new byte[8192];int count;
                    while((count=input.read(buffer))!=-1){if(bytes.size()+count>5*1024*1024)throw new java.io.IOException();bytes.write(buffer,0,count);}
                    byte[] encoded=bytes.toByteArray();android.graphics.BitmapFactory.Options options=new android.graphics.BitmapFactory.Options();options.inJustDecodeBounds=true;
                    android.graphics.BitmapFactory.decodeByteArray(encoded,0,encoded.length,options);
                    if(options.outWidth<=0 || options.outHeight<=0 || options.outWidth>4096 || options.outHeight>4096)throw new java.io.IOException();
                    options.inJustDecodeBounds=false;options.inSampleSize=Math.max(1,Math.max(options.outWidth,options.outHeight)/1536);
                    android.graphics.Bitmap bitmap=android.graphics.BitmapFactory.decodeByteArray(encoded,0,encoded.length,options);
                    if(bitmap==null)throw new java.io.IOException();
                    String value;
                    try {
                        int width=bitmap.getWidth(),height=bitmap.getHeight();int[] pixels=new int[width*height];bitmap.getPixels(pixels,0,width,0,0,width,height);
                        com.google.zxing.RGBLuminanceSource source=new com.google.zxing.RGBLuminanceSource(width,height,pixels);
                        value=new com.google.zxing.qrcode.QRCodeReader().decode(new com.google.zxing.BinaryBitmap(new com.google.zxing.common.HybridBinarizer(source))).getText();
                        LinkOffer.parse(value,System.currentTimeMillis());
                    } finally {bitmap.recycle();}
                    final String link=value;runOnUiThread(() -> {if(!isDestroyed())showLinkOffer(link);});
                }catch(Exception invalid){runOnUiThread(() -> {if(!isDestroyed()){Toast.makeText(this,"No valid, unexpired Heimdall QR found. Check the device clock or generate a new QR.",Toast.LENGTH_LONG).show();if(browser==null)configure();}});}
            },"Heimdall-QR-image").start();return;
        }
        if (request == EXPORT_PACK) {
            String content = pendingPack; pendingPack = null;
            Uri selected = data == null ? null : data.getData();
            if (result == RESULT_OK && content != null && selected != null && "content".equals(selected.getScheme())
                && selected.getAuthority() != null && !selected.getAuthority().startsWith(getPackageName())
                && checkUriPermission(selected, android.os.Process.myPid(), android.os.Process.myUid(), Intent.FLAG_GRANT_WRITE_URI_PERMISSION) == PackageManager.PERMISSION_GRANTED) {
                try (java.io.OutputStream output = getContentResolver().openOutputStream(selected, "wt")) {
                    if (output == null) throw new java.io.IOException();
                    output.write(content.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    Toast.makeText(this, "Appearance pack saved", Toast.LENGTH_SHORT).show();
                } catch (Exception error) { Toast.makeText(this, "Could not save appearance pack", Toast.LENGTH_LONG).show(); }
            }
            immersive(); return;
        }
        if (request != FRAME_FILE || frameCallback == null) return;
        ValueCallback<Uri[]> callback = frameCallback; frameCallback = null;
        Uri[] files = WebChromeClient.FileChooserParams.parseResult(result, data);
        Uri selected = files != null && files.length == 1 ? files[0] : null;
        boolean accepted = false;
        if (selected != null && "content".equals(selected.getScheme()) && selected.getAuthority() != null
            && !selected.getAuthority().startsWith(getPackageName()) && selected.getUserInfo() == null
            && checkUriPermission(selected, android.os.Process.myPid(), android.os.Process.myUid(), Intent.FLAG_GRANT_READ_URI_PERMISSION) == PackageManager.PERMISSION_GRANTED) {
            try (AssetFileDescriptor file = getContentResolver().openAssetFileDescriptor(selected, "r")) {
                String type = getContentResolver().getType(selected);
                accepted = file != null && file.getLength() <= (choosingPack ? 1100000 : 5L * 1024 * 1024)
                    && (choosingPack ? true
                        : ("image/png".equals(type) || "image/jpeg".equals(type) || "image/webp".equals(type)));
            } catch (Exception error) { accepted = false; }
        }
        callback.onReceiveValue(accepted ? new Uri[] { selected } : null);
        if (selected != null && !accepted) Toast.makeText(this, choosingPack ? "Choose a JSON appearance pack up to 1.1 MB" : "Choose a PNG, JPEG or WebP image up to 5 MiB", Toast.LENGTH_LONG).show();
        immersive();
    }

    private void chooseLinkSource() {
        new AlertDialog.Builder(this).setTitle("Link from your PC")
            .setItems(new String[]{"Scan with camera", "Choose QR image"},(dialog,which) -> {
                try {
                    if(which==0)startActivityForResult(new Intent(this,ScanActivity.class),SCAN_LINK);
                    else startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"),QR_IMAGE);
                }catch(ActivityNotFoundException error){Toast.makeText(this,"No image picker is available",Toast.LENGTH_LONG).show();if(browser==null)configure();}
            }).setNegativeButton("Cancel",(d,w) -> {if(browser==null)configure();}).setOnCancelListener(d -> {if(browser==null)configure();}).show();
    }
    private void showLinkOffer(String text) {
        try {
            LinkOffer offer=LinkOffer.parse(text,System.currentTimeMillis());
            new AlertDialog.Builder(this).setTitle("Confirm PC link")
                .setMessage("PC: "+offer.origin+"\nRequested access: "+("control".equals(offer.scope)?"READ AND WINDOWS CONTROLS":"READ-ONLY")
                    +"\n\nOnly continue for a QR displayed by your own PC. Its CA must already be trusted. The dashboard will ask you to confirm pairing; Windows enforces the actual permission.")
                .setPositiveButton("Continue",(d,w) -> {
                    if(offer.expires<=System.currentTimeMillis()){Toast.makeText(this,"QR expired. Generate another on the PC.",Toast.LENGTH_LONG).show();if(browser==null)configure();return;}
                    String previous=getPreferences(MODE_PRIVATE).getString("origin","");
                    if(!previous.isEmpty() && !previous.equals(offer.origin)) {
                        CookieManager.getInstance().removeAllCookies(null);CookieManager.getInstance().flush();android.webkit.WebStorage.getInstance().deleteAllData();
                    }
                    getPreferences(MODE_PRIVATE).edit().putString("origin",offer.origin).apply();
                    if(browser!=null){browser.stopLoading();browser.destroy();}
                    openDashboard(offer.origin,offer.fragment);
                }).setNegativeButton("Cancel",(d,w) -> {if(browser==null)configure();}).setOnCancelListener(d -> {if(browser==null)configure();}).show();
        }catch(Exception invalid){Toast.makeText(this,"Invalid or expired Heimdall QR. Generate a fresh one on the PC.",Toast.LENGTH_LONG).show();if(browser==null)configure();}
    }
}
