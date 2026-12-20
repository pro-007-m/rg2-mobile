package io.github.pro007m.rg2;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.EditText;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.webkit.WebSettingsCompat;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Android services for the packaged offline UI. No remote page receives a native bridge. */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    private static final String START_URL = ORIGIN + "/assets/www/index.html";
    private static final int EXPORT_REQUEST = 4101;
    private static final int IMPORT_REQUEST = 4102;
    private static final int CAMERA_REQUEST = 4103;
    private PermissionRequest pendingCamera;
    private boolean cameraPromptOpen;
    private static final int MAX_DATA_BYTES = 8 * 1024 * 1024;
    // The JSON envelope escapes quotes/backslashes in the document a second
    // time. Still bound the message while admitting every valid 8MiB export.
    private static final int MAX_MESSAGE_CHARS = 2 * MAX_DATA_BYTES + 4096;
    private final ExecutorService documents = Executors.newSingleThreadExecutor();
    private WebView webView;
    private AndroidUpdater updater;
    private FrameLayout content;
    private boolean keepAwakeRequested;
    private boolean destroyed;
    private boolean resumed;
    private LocalSpeech speech;
    private boolean documentPickerOpen;
    private int pendingDocumentRequest;
    private String pendingExport;
    private enum DocumentKind { BACKUP, PUZZLE, REVIEW }
    private DocumentKind pendingDocumentKind;
    private String resolvedTheme;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        content = new FrameLayout(this);
        content.setBackgroundColor(Color.rgb(245, 242, 235));
        webView = new WebView(this);
        updater = new AndroidUpdater(this, status -> dispatch("twistforge:update", status.toString()));
        content.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        setContentView(content);
        configureInsets();
        configureWebView();
        applyTheme(isSystemDark());
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            new AlertDialog.Builder(this)
                .setTitle("Обновите Android System WebView")
                .setMessage("Для работы TwistForge нужна современная версия Android System WebView или Chrome. Обновите её и откройте приложение снова.")
                .setPositiveButton("Закрыть", (dialog, which) -> finish())
                .setCancelable(false).show();
            return;
        }
        WebViewCompat.addWebMessageListener(webView, "RG2NativePort",
            Collections.singleton(ORIGIN), (view, message, sourceOrigin, isMainFrame, reply) -> {
                if (!isMainFrame || !isTrustedOrigin(sourceOrigin) || !isTrustedPage()) return;
                String raw = message.getData();
                if (raw == null || raw.length() > MAX_MESSAGE_CHARS) return;
                String command = "";
                try {
                    JSONObject data = new JSONObject(raw);
                    command = data.optString("type", "");
                    handleCommand(command, data);
                    reply.postMessage(new JSONObject().put("type", command).put("ok", true).toString());
                } catch (Exception error) {
                    try {
                        reply.postMessage(new JSONObject().put("type", command).put("ok", false)
                            .put("message", "Не удалось выполнить действие Android.").toString());
                    } catch (JSONException ignored) { }
                    showToast("Не удалось выполнить действие. Попробуйте ещё раз.");
                }
            });
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        webView.loadUrl(START_URL + (BuildConfig.DEBUG && getPackageName().endsWith(".preview") ? "#view=phase&id=BEGIN_5X5" : ""));
    }

    @SuppressWarnings("deprecation")
    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setTextZoom(Math.round(getResources().getConfiguration().fontScale * 100));
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(settings, false);
        }
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setGeolocationEnabled(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        WebViewAssetLoader.AssetsPathHandler assets = new WebViewAssetLoader.AssetsPathHandler(this);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", path -> {
                WebResourceResponse response = assets.handle(path);
                if (response == null) return null;
                String lower = path.toLowerCase(Locale.ROOT);
                if (lower.endsWith(".mjs") || lower.endsWith(".js")) response.setMimeType("text/javascript");
                else if (lower.endsWith(".json")) response.setMimeType("application/json");
                else if (lower.endsWith(".wasm")) response.setMimeType("application/wasm");
                else if (lower.endsWith(".svg")) response.setMimeType("image/svg+xml");
                else if (lower.endsWith(".woff2")) response.setMimeType("font/woff2");
                return response;
            }).build();
        webView.setWebViewClient(new WebViewClientCompat() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (isTrustedOrigin(request.getUrl())) {
                    WebResourceResponse response = loader.shouldInterceptRequest(request.getUrl());
                    if (response != null) return response;
                }
                // Every render dependency must be in the APK. Never fetch a remote subresource.
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                    Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (isTrustedOrigin(request.getUrl()) && request.getUrl().getPath() != null
                        && request.getUrl().getPath().startsWith("/assets/www/")) return false;
                if (request.isForMainFrame() && request.hasGesture()) openExternal(request.getUrl().toString());
                return true;
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (isTrustedPage()) {
                    dispatchSystemTheme();
                    dispatchNativeInfo();
                    updater.onAppReady();
                }
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                String[] resources = request.getResources();
                if (!isTrustedPage() || !isTrustedOrigin(request.getOrigin()) || cameraPromptOpen
                        || resources.length != 1 || !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0])) {
                    request.deny();
                    return;
                }
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
                    return;
                }
                pendingCamera = request;
                cameraPromptOpen = true;
                requestPermissions(new String[] { Manifest.permission.CAMERA }, CAMERA_REQUEST);
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingCamera == request) pendingCamera = null;
            }

            @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                if (!isTrustedPage()) { result.cancel(); return true; }
                new AlertDialog.Builder(MainActivity.this).setTitle("TwistForge").setMessage(message)
                    .setPositiveButton("Да", (dialog, which) -> result.confirm())
                    .setNegativeButton("Отмена", (dialog, which) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                if (!isTrustedPage()) { result.cancel(); return true; }
                new AlertDialog.Builder(MainActivity.this).setTitle("TwistForge").setMessage(message)
                    .setPositiveButton("ОК", (dialog, which) -> result.confirm())
                    .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsPrompt(WebView view, String url, String message, String initial, JsPromptResult result) {
                if (!isTrustedPage()) { result.cancel(); return true; }
                EditText input = new EditText(MainActivity.this);
                input.setText(initial == null ? "" : initial);
                new AlertDialog.Builder(MainActivity.this).setTitle("TwistForge").setMessage(message).setView(input)
                    .setPositiveButton("ОК", (dialog, which) -> result.confirm(input.getText().toString()))
                    .setNegativeButton("Отмена", (dialog, which) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }
            @Override public boolean onConsoleMessage(ConsoleMessage message) {
                // Release builds do not put article/user state or JS payloads in device logs.
                return !BuildConfig.DEBUG || super.onConsoleMessage(message);
            }
        });
        webView.setDownloadListener((url, agent, disposition, mime, length) -> openExternal(url));
    }

    private void handleCommand(String command, JSONObject data) throws Exception {
        switch (command) {
            case "ready":
                dispatchSystemTheme();
                dispatchNativeInfo();
                break;
            case "update-status": updater.announce(); break;
            case "update-check": updater.check(); break;
            case "update-download": updater.download(); break;
            case "update-cancel": updater.cancel(); break;
            case "update-install": updater.install(); break;
            case "blind-speak": speakBlind(data.getString("text").trim()); break;
            case "clipboard": {
                String text = data.getString("text");
                if (text.length() > 1024 * 1024) throw new IllegalArgumentException();
                ClipboardManager clipboard = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                clipboard.setPrimaryClip(ClipData.newPlainText("TwistForge", text));
                break;
            }
            case "theme": {
                String theme = data.getString("resolved");
                if (!theme.equals("graphite") && !theme.equals("atelier")
                        && !theme.equals("dark") && !theme.equals("light")) throw new IllegalArgumentException();
                resolvedTheme = theme;
                applyTheme(theme.equals("graphite") || theme.equals("dark"));
                break;
            }
            case "keep-awake":
                keepAwakeRequested = data.getBoolean("enabled");
                applyKeepAwake();
                break;
            case "haptic":
                webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                break;
            case "open-external":
                if (!openExternal(data.getString("url"))) throw new IllegalArgumentException();
                break;
            case "export-data":
                beginExport(data.getString("text"), "TwistForge-backup.json", DocumentKind.BACKUP);
                break;
            case "export-puzzle": {
                String text = data.getString("text");
                JSONObject game = new JSONObject(text);
                if (!"rg2-puzzle-game".equals(game.optString("schema")) || game.optInt("version") != 1) throw new IllegalArgumentException();
                String name = data.optString("name", "TwistForge-puzzle.json");
                if (!name.matches("(RG2|TwistForge)-(cube|pyramid|dodecahedron)-[0-9]{1,2}\\.json")) name = "TwistForge-puzzle.json";
                beginExport(text, name, DocumentKind.PUZZLE);
                break;
            }
            case "export-review": {
                String text = data.getString("text");
                validateReview(new JSONObject(text));
                String name = data.optString("name", "TwistForge-Review.json");
                if (!name.matches("TwistForge-Review(-[A-Za-z0-9_-]{1,60})?\\.json")) name = "TwistForge-Review.json";
                beginExport(text, name, DocumentKind.REVIEW);
                break;
            }
            case "import-data":
                beginImport(DocumentKind.BACKUP);
                break;
            case "import-puzzle":
                beginImport(DocumentKind.PUZZLE);
                break;
            case "import-review":
                beginImport(DocumentKind.REVIEW);
                break;
            default: throw new IllegalArgumentException();
        }
    }

    // Only the trusted main frame reaches this entry point. Empty text cancels
    // pending initialization as well as an utterance already being spoken.
    private void speakBlind(String text) {
        if (text.isEmpty()) {
            if (speech != null) speech.stop();
            return;
        }
        if (!resumed || destroyed) return;
        if (text.length() > TextToSpeech.getMaxSpeechInputLength()) {
            dispatch("rg2:voice-unavailable", null);
            return;
        }
        if (speech == null) speech = new LocalSpeech();
        speech.read(text);
    }

    private final class LocalSpeech {
        private final Handler main = new Handler(getMainLooper());
        private final Runnable timeout = this::unavailable;
        private TextToSpeech engine;
        private boolean ready;
        private String pending;
        private int request;

        void read(String text) {
            pending = text;
            request++;
            if (ready) {
                play();
            } else if (engine == null) {
                try {
                    // The initial callback can precede the constructor return.
                    main.postDelayed(timeout, 10000);
                    engine = new TextToSpeech(getApplicationContext(),
                        status -> main.post(() -> initialized(status)));
                } catch (RuntimeException error) { unavailable(); }
            }
        }

        private void initialized(int status) {
            if (speech != this || destroyed) return;
            main.removeCallbacks(timeout);
            if (status != TextToSpeech.SUCCESS) { unavailable(); return; }
            try {
                Voice best = null;
                Set<Voice> voices = engine.getVoices();
                if (voices != null) {
                    for (Voice voice : voices) {
                        if (voice == null || voice.getLocale() == null ||
                            !"ru".equals(voice.getLocale().getLanguage()) ||
                            voice.isNetworkConnectionRequired() ||
                            (voice.getFeatures() != null &&
                             voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))) continue;
                        if (best == null || voice.getQuality() > best.getQuality()) best = voice;
                    }
                }
                // Do not call setLanguage(), which can select a network voice.
                if (best == null || engine.setVoice(best) != TextToSpeech.SUCCESS ||
                    !best.equals(engine.getVoice())) { unavailable(); return; }
                engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { }
                    @Override public void onDone(String id) { }
                    @Override public void onError(String id) {
                        main.post(() -> {
                            if (String.valueOf(request).equals(id)) unavailable();
                        });
                    }
                });
                ready = true;
                play();
            } catch (RuntimeException error) { unavailable(); }
        }

        private void play() {
            if (pending == null || !resumed || !isTrustedPage()) return;
            try {
                if (engine.speak(pending, TextToSpeech.QUEUE_FLUSH, null,
                        String.valueOf(request)) != TextToSpeech.SUCCESS) unavailable();
            } catch (RuntimeException error) { unavailable(); }
        }

        private void unavailable() {
            if (speech != this) return;
            boolean notify = pending != null && resumed && !destroyed;
            close();
            if (notify) dispatch("rg2:voice-unavailable", null);
        }

        void stop() {
            request++;
            pending = null;
            if (engine != null && ready) {
                try { engine.stop(); } catch (RuntimeException ignored) { }
            }
        }

        void close() {
            stop();
            speech = null;
            main.removeCallbacks(timeout);
            if (engine != null) {
                try { engine.shutdown(); } catch (RuntimeException ignored) { }
                engine = null;
            }
        }
    }

    private static void validateReview(JSONObject review) throws JSONException {
        Object version = review.opt("version");
        if (!"twistforge-review".equals(review.opt("schema")) || !(version instanceof Integer) || ((Integer) version) != 1)
            throw new IllegalArgumentException("Unsupported review envelope");
    }

    private void beginExport(String text, String name, DocumentKind kind) throws Exception {
        if (documentPickerOpen || text.getBytes(StandardCharsets.UTF_8).length > MAX_DATA_BYTES) {
            throw new IllegalStateException();
        }
        new JSONObject(text);
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, name);
        pendingExport = text;
        pendingDocumentKind = kind;
        pendingDocumentRequest = EXPORT_REQUEST;
        documentPickerOpen = true;
        try { startActivityForResult(intent, EXPORT_REQUEST); }
        catch (Exception error) { pendingExport = null; pendingDocumentKind = null; pendingDocumentRequest = 0; documentPickerOpen = false; throw error; }
    }

    private void beginImport(DocumentKind kind) {
        if (documentPickerOpen) throw new IllegalStateException();
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[] {"application/json", "text/plain", "application/octet-stream"});
        pendingDocumentKind = kind;
        pendingDocumentRequest = IMPORT_REQUEST;
        documentPickerOpen = true;
        try { startActivityForResult(intent, IMPORT_REQUEST); }
        catch (Exception error) { pendingDocumentKind = null; pendingDocumentRequest = 0; documentPickerOpen = false; throw error; }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == AndroidUpdater.SETTINGS_REQUEST || requestCode == AndroidUpdater.INSTALL_REQUEST) {
            updater.activityResult(requestCode);
            return;
        }
        if (requestCode != EXPORT_REQUEST && requestCode != IMPORT_REQUEST) return;
        if (!documentPickerOpen || pendingDocumentKind == null || requestCode != pendingDocumentRequest) return;
        String exportText = pendingExport;
        DocumentKind kind = pendingDocumentKind;
        pendingExport = null;
        pendingDocumentKind = null;
        pendingDocumentRequest = 0;
        if (resultCode != RESULT_OK || data == null || data.getData() == null) { documentPickerOpen = false; return; }
        Uri uri = data.getData();
        documents.execute(() -> {
            try {
                if (requestCode == EXPORT_REQUEST) {
                    if (exportText == null) return;
                    try (OutputStream stream = getContentResolver().openOutputStream(uri, "wt")) {
                        if (stream == null) throw new IllegalStateException();
                        stream.write(exportText.getBytes(StandardCharsets.UTF_8));
                    }
                    runOnUiThread(() -> showToast(kind == DocumentKind.REVIEW ? "Все пометки сохранены одним файлом." : kind == DocumentKind.PUZZLE ? "Партия сохранена." : "Резервная копия сохранена."));
                } else {
                    String text;
                    try (InputStream stream = getContentResolver().openInputStream(uri)) {
                        if (stream == null) throw new IllegalStateException();
                        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                        byte[] block = new byte[16384];
                        int count;
                        while ((count = stream.read(block)) != -1) {
                            if (bytes.size() + count > MAX_DATA_BYTES) throw new IllegalArgumentException();
                            bytes.write(block, 0, count);
                        }
                        text = StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                            .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes.toByteArray())).toString();
                    }
                    // Import validation and explicit replacement confirmation belong to the UI.
                    String jsonText = text.startsWith("\uFEFF") ? text.substring(1) : text;
                    JSONObject parsed = new JSONObject(jsonText);
                    if (kind == DocumentKind.REVIEW) {
                        validateReview(parsed);
                        runOnUiThread(() -> evaluate("window.TwistForgeReview?.receiveImport(" + JSONObject.quote(jsonText) + ");"));
                    } else {
                        String receiver = kind == DocumentKind.PUZZLE ? "receivePuzzleImport" : "receiveImport";
                        runOnUiThread(() -> evaluate("if(window.RG2Mobile&&window.RG2Mobile." + receiver + "){window.RG2Mobile." + receiver + "("
                            + JSONObject.quote(jsonText) + ");}"));
                    }
                }
            } catch (Exception error) {
                runOnUiThread(() -> showToast(kind == DocumentKind.REVIEW ? "Не удалось открыть или сохранить пометки. Нужен файл TwistForge JSON до 8 МБ." : requestCode == IMPORT_REQUEST
                    ? "Не удалось прочитать JSON-копию. Проверьте файл (до 8 МБ)."
                    : "Не удалось сохранить резервную копию."));
            } finally {
                runOnUiThread(() -> documentPickerOpen = false);
            }
        });
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != CAMERA_REQUEST) return;
        cameraPromptOpen = false;
        PermissionRequest request = pendingCamera;
        pendingCamera = null;
        if (request == null) return;
        if (isTrustedPage() && isTrustedOrigin(request.getOrigin()) && results.length == 1
                && results[0] == PackageManager.PERMISSION_GRANTED && Manifest.permission.CAMERA.equals(permissions[0])) {
            request.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
        } else {
            request.deny();
        }
    }

    private static boolean isTrustedOrigin(Uri uri) {
        return uri != null && "https".equalsIgnoreCase(uri.getScheme()) && HOST.equalsIgnoreCase(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443) && uri.getUserInfo() == null;
    }

    private boolean isTrustedPage() {
        if (destroyed || webView == null || webView.getUrl() == null) return false;
        Uri uri = Uri.parse(webView.getUrl());
        return isTrustedOrigin(uri) && "/assets/www/index.html".equals(uri.getPath());
    }

    private boolean openExternal(String value) {
        if (value == null || value.length() > 8192) return false;
        Uri uri = Uri.parse(value);
        if ("mailto".equalsIgnoreCase(uri.getScheme())) {
            try { startActivity(new Intent(Intent.ACTION_SENDTO, uri)); return true; }
            catch (ActivityNotFoundException error) { showToast("На устройстве не найдено почтовое приложение."); return false; }
        }
        if ((!"https".equalsIgnoreCase(uri.getScheme()) && !"http".equalsIgnoreCase(uri.getScheme())) || uri.getHost() == null
                || uri.getHost().isEmpty() || uri.getUserInfo() != null || isTrustedOrigin(uri)) return false;
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(intent);
            return true;
        } catch (ActivityNotFoundException error) {
            showToast("На устройстве не найден браузер для этой ссылки.");
            return false;
        }
    }

    @Override public void onBackPressed() { handleBack(); }
    private void handleBack() {
        if (!isTrustedPage()) { moveTaskToBack(true); return; }
        webView.evaluateJavascript("(function(){try{return Boolean(window.RG2Mobile&&window.RG2Mobile.back&&window.RG2Mobile.back());}catch(e){return false;}})()",
            result -> { if (!destroyed && !"true".equals(result)) moveTaskToBack(true); });
    }

    @Override protected void onPause() {
        resumed = false;
        if (speech != null) speech.stop();
        dispatch("rg2:pause", null);
        if (webView != null) webView.onPause();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (webView != null) { webView.onResume(); applyKeepAwake(); dispatch("rg2:resume", null); }
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        webView.getSettings().setTextZoom(Math.round(config.fontScale * 100));
        if (resolvedTheme == null) applyTheme(isSystemDark());
        dispatchSystemTheme();
    }

    private void dispatchSystemTheme() {
        dispatch("rg2:system-theme", "{dark:" + isSystemDark() + "}");
    }
    private void dispatchNativeInfo() {
        evaluate("window.RG2Mobile?.receiveNativeInfo({version:" + JSONObject.quote(BuildConfig.VERSION_NAME)
            + ",sdk:" + Build.VERSION.SDK_INT + ",installer:null,githubUpdates:" + updater.isEnabled() + "});");
    }
    private boolean isSystemDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }
    private void applyKeepAwake() {
        if (keepAwakeRequested) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
    private void dispatch(String event, String detailExpression) {
        evaluate("window.dispatchEvent(new CustomEvent(" + JSONObject.quote(event)
            + (detailExpression == null ? "" : ",{detail:" + detailExpression + "}") + "));" );
    }
    private void evaluate(String script) { if (isTrustedPage()) webView.evaluateJavascript(script, null); }

    @SuppressWarnings("deprecation")
    private void configureInsets() {
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        content.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
    }

    @SuppressWarnings("deprecation")
    private void applyTheme(boolean dark) {
        int color = dark ? Color.rgb(24, 27, 34) : Color.rgb(245, 242, 235);
        content.setBackgroundColor(color);
        webView.setBackgroundColor(color);
        getWindow().setStatusBarColor(color);
        getWindow().setNavigationBarColor(color);
        View decor = getWindow().getDecorView();
        int flags = decor.getSystemUiVisibility();
        flags = dark ? flags & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : flags | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= 26) flags = dark ? flags & ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
            : flags | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        decor.setSystemUiVisibility(flags);
        if (Build.VERSION.SDK_INT >= 30 && decor.getWindowInsetsController() != null) {
            int masks = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            decor.getWindowInsetsController().setSystemBarsAppearance(dark ? 0 : masks, masks);
        }
    }

    private void showToast(String text) { if (!destroyed) Toast.makeText(this, text, Toast.LENGTH_SHORT).show(); }

    @Override protected void onDestroy() {
        destroyed = true;
        if (speech != null) speech.close();
        if (pendingCamera != null) {
            pendingCamera.deny();
            pendingCamera = null;
        }
        if (updater != null) updater.close();
        documents.shutdown();
        pendingExport = null;
        pendingDocumentKind = null;
        pendingDocumentRequest = 0;
        if (webView != null) {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
                WebViewCompat.removeWebMessageListener(webView, "RG2NativePort");
            }
            content.removeView(webView);
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
