package io.github.pro007m.rg2;

import android.app.Activity;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

import javax.net.ssl.HttpsURLConnection;

/** User-initiated direct APK updates. All IO stays outside the offline WebView. */
final class AndroidUpdater {
    static final int SETTINGS_REQUEST = 4111;
    static final int INSTALL_REQUEST = 4112;
    private static final String APK_MIME = "application/vnd.android.package-archive";
    private static final int MAX_METADATA = 512 * 1024;
    private final Activity activity;
    private final Consumer<JSONObject> observer;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final boolean enabled;

    // State is owned by the UI thread. Only the current job can publish results.
    private Job job;
    private UpdateRelease release;
    private File verifiedFile;
    private String phase = "idle";
    private String message = "Проверь, есть ли новая версия TwistForge на GitHub.";
    private String retry = "check";
    private int progress;
    private boolean closed;

    AndroidUpdater(Activity activity, Consumer<JSONObject> observer) {
        this.activity = activity;
        this.observer = observer;
        enabled = BuildConfig.GITHUB_UPDATES && hasCanonicalSigner();
    }

    private boolean cleanupStarted;

    void onAppReady() {
        if (cleanupStarted || closed || !enabled) return;
        cleanupStarted = true;
        worker.execute(() -> UpdateCleanup.prune(activity.getCacheDir(), BuildConfig.VERSION_NAME, System.currentTimeMillis()));
    }

    boolean isEnabled() { return enabled; }

    void announce() {
        if (closed) return;
        try {
            JSONObject state = new JSONObject().put("enabled", enabled).put("phase", phase)
                .put("message", message).put("progress", progress).put("retry", retry);
            if (release != null) state.put("version", release.version).put("bytes", release.bytes);
            observer.accept(state);
        } catch (JSONException impossible) { throw new IllegalStateException(impossible); }
    }

    private void update(String next, String text) {
        phase = next;
        message = text;
        announce();
    }

    void check() {
        if (!enabled || closed || job != null || "installer".equals(phase) || "permission".equals(phase)) return;
        release = null;
        verifiedFile = null;
        retry = "check";
        progress = 0;
        Job operation = new Job();
        job = operation;
        update("checking", "Проверяем выпуски на GitHub…");
        worker.execute(() -> {
            try {
                UpdateRelease found = UpdateRelease.parse(fetchMetadata(operation), BuildConfig.VERSION_NAME);
                finish(operation, () -> {
                    release = found;
                    if (found == null) update("current", "У тебя последняя версия TwistForge.");
                    else update("available", "Доступна версия " + found.version + ".");
                });
            } catch (Exception error) {
                finish(operation, () -> update("error", userMessage(error, "Проверка обновлений не удалась. Проверь подключение и повтори.")));
            }
        });
    }

    void download() {
        if (!enabled || closed || job != null || release == null
                || !("available".equals(phase) || "error".equals(phase) && "download".equals(retry))) return;
        UpdateRelease candidate = release;
        retry = "download";
        progress = 0;
        Job operation = new Job();
        job = operation;
        update("downloading", "Скачиваем APK…");
        worker.execute(() -> {
            try {
                File downloaded = fetchApk(operation, candidate);
                finish(operation, () -> {
                    verifiedFile = downloaded;
                    progress = 100;
                    update("ready", "APK проверен. Можешь открыть системное окно установки.");
                });
            } catch (Exception error) {
                finish(operation, () -> update("error", userMessage(error, "Загрузка не удалась. Проверь подключение и повтори.")));
            }
        });
    }

    void cancel() {
        if (closed || job == null || !("checking".equals(phase) || "downloading".equals(phase))) return;
        job.cancel();
        job = null;
        progress = 0;
        update(release == null ? "idle" : "available", "Действие отменено.");
    }

    void install() {
        if (!enabled || closed || job != null || release == null || verifiedFile == null
                || !("ready".equals(phase) || "permission".equals(phase))) return;
        if (!canInstall()) {
            update("permission", "Разреши установку из TwistForge в настройках Android. Затем вернись и нажми «Установить обновление».");
            try {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName()));
                activity.startActivityForResult(settings, SETTINGS_REQUEST);
            } catch (RuntimeException error) {
                update("ready", "Открой в настройках Android раздел «Установка неизвестных приложений» и выбери TwistForge.");
            }
            return;
        }

        Job operation = new Job();
        UpdateRelease candidate = release;
        File file = verifiedFile;
        retry = "download";
        job = operation;
        update("verifying", "Проверяем APK перед установкой…");
        worker.execute(() -> {
            try {
                verifyArchive(file, candidate);
                finish(operation, () -> openInstaller(file));
            } catch (Exception error) {
                finish(operation, () -> {
                    verifiedFile = null;
                    update("error", userMessage(error, "Не удалось проверить APK. Скачай обновление ещё раз."));
                });
            }
        });
    }

    void activityResult(int requestCode) {
        if (closed) return;
        if (requestCode == SETTINGS_REQUEST && "permission".equals(phase) && canInstall()) {
            update("ready", "Установка разрешена. Нажми «Установить обновление».");
        } else if (requestCode == INSTALL_REQUEST && "installer".equals(phase)) {
            update("ready", "Если установка не завершилась, её можно открыть снова.");
        }
    }

    void close() {
        closed = true;
        if (job != null) job.cancel();
        worker.shutdownNow();
    }

    private void finish(Job operation, Runnable action) {
        activity.runOnUiThread(() -> {
            if (closed || job != operation || operation.cancelled) return;
            job = null;
            action.run();
        });
    }

    private void openInstaller(File file) {
        if (!canInstall()) {
            update("ready", "Снова нажми «Установить обновление», чтобы открыть настройки Android.");
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".updates", file);
            Intent installer = new Intent(Intent.ACTION_INSTALL_PACKAGE);
            installer.setDataAndType(uri, APK_MIME);
            installer.setClipData(ClipData.newRawUri("TwistForge update", uri));
            installer.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            installer.putExtra(Intent.EXTRA_RETURN_RESULT, true);
            ResolveInfo systemInstaller = activity.getPackageManager().resolveActivity(installer,
                PackageManager.MATCH_DEFAULT_ONLY | PackageManager.MATCH_SYSTEM_ONLY);
            if (systemInstaller == null || systemInstaller.activityInfo == null) {
                throw new IllegalStateException("No Android system package installer");
            }
            installer.setComponent(new ComponentName(systemInstaller.activityInfo.packageName, systemInstaller.activityInfo.name));
            update("installer", "Подтверди обновление в системном окне Android.");
            activity.startActivityForResult(installer, INSTALL_REQUEST);
        } catch (RuntimeException error) {
            update("ready", "Не удалось открыть установщик Android. Попробуй ещё раз или открой выпуски GitHub.");
        }
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < 26 || activity.getPackageManager().canRequestPackageInstalls();
    }

    private String fetchMetadata(Job operation) throws Exception {
        HttpsURLConnection connection = connect(operation, URI.create(UpdateRelease.METADATA), true);
        try {
            requireOk(connection);
            if (connection.getContentLengthLong() > MAX_METADATA) throw new IOException("Ответ GitHub слишком большой.");
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    operation.ensureActive();
                    if (output.size() + count > MAX_METADATA) throw new IOException("Ответ GitHub слишком большой.");
                    output.write(buffer, 0, count);
                }
                return new String(output.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally { operation.disconnect(connection); }
    }

    private HttpsURLConnection connectApk(Job operation, UpdateRelease candidate) throws Exception {
        URI target = candidate.download;
        for (int attempt = 0; attempt < 5; attempt++) {
            if (!candidate.allowsRedirect(target)) throw new IOException("GitHub перенаправил загрузку на неподдерживаемый адрес.");
            HttpsURLConnection connection = connect(operation, target, false);
            boolean retain = false;
            try {
                int response = connection.getResponseCode();
                if (response == 200) {
                    retain = true;
                    return connection;
                }
                if (response != 301 && response != 302 && response != 303 && response != 307 && response != 308) {
                    throw new IOException("Не удалось получить APK с GitHub (HTTP " + response + ").");
                }
                String redirect = connection.getHeaderField("Location");
                if (redirect == null || redirect.length() > 8192) throw new IOException("Неверное перенаправление GitHub.");
                target = target.resolve(new URI(redirect));
            } finally { if (!retain) operation.disconnect(connection); }
        }
        throw new IOException("Слишком много перенаправлений при загрузке APK.");
    }

    private File fetchApk(Job operation, UpdateRelease candidate) throws Exception {
        File staging = new File(activity.getCacheDir(), "update-staging");
        File verified = new File(activity.getCacheDir(), "verified-update");
        if ((!staging.isDirectory() && !staging.mkdirs()) || (!verified.isDirectory() && !verified.mkdirs())) {
            throw new IOException("Не удалось создать временное хранилище APK.");
        }
        File ready = new File(verified, "TwistForge-Mobile-" + candidate.version + ".apk");
        if (ready.isFile()) {
            try { verifyArchive(ready, candidate); return ready; }
            catch (Exception invalidCache) { if (!ready.delete()) throw new IOException("Не удалось заменить сохранённый APK."); }
        }

        File temporary = File.createTempFile("download-", ".apk", staging);
        try {
            HttpsURLConnection connection = connectApk(operation, candidate);
            try {
                long header = connection.getContentLengthLong();
                if (header != -1 && header != candidate.bytes) throw new IOException("GitHub вернул APK неожиданного размера.");
                try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(temporary)) {
                    long bytes = 0;
                    int lastPercent = -1;
                    int count;
                    byte[] buffer = new byte[65536];
                    while ((count = input.read(buffer)) != -1) {
                        operation.ensureActive();
                        bytes += count;
                        if (bytes > candidate.bytes) throw new IOException("Размер APK не совпал с опубликованным.");
                        output.write(buffer, 0, count);
                        int percent = (int) (bytes * 100 / candidate.bytes);
                        if (percent > lastPercent && (percent % 2 == 0 || percent == 100)) {
                            lastPercent = percent;
                            notifyProgress(operation, percent);
                        }
                    }
                    if (bytes != candidate.bytes) throw new IOException("Загрузка APK прервалась. Попробуй ещё раз.");
                }
            } finally { operation.disconnect(connection); }
            operation.ensureActive();
            verifyArchive(temporary, candidate);
            operation.ensureActive();
            if (!temporary.renameTo(ready)) throw new IOException("Не удалось сохранить проверенный APK.");
            // A newer package can be awaiting Android's installation confirmation.
            UpdateCleanup.prune(activity.getCacheDir(), BuildConfig.VERSION_NAME, System.currentTimeMillis());
            return ready;
        } finally { if (temporary.exists()) temporary.delete(); }
    }

    private void notifyProgress(Job operation, int percent) {
        activity.runOnUiThread(() -> {
            if (!closed && job == operation && !operation.cancelled) {
                progress = percent;
                announce();
            }
        });
    }

    private HttpsURLConnection connect(Job operation, URI uri, boolean metadata) throws Exception {
        operation.ensureActive();
        HttpsURLConnection connection = (HttpsURLConnection) uri.toURL().openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(20000);
        connection.setUseCaches(false);
        connection.setRequestProperty("Accept-Encoding", "identity");
        connection.setRequestProperty("User-Agent", "TwistForge-Android-Updater");
        if (metadata) {
            connection.setRequestProperty("Accept", "application/vnd.github+json");
            connection.setRequestProperty("X-GitHub-Api-Version", "2022-11-28");
        }
        operation.attach(connection);
        return connection;
    }

    private static void requireOk(HttpsURLConnection connection) throws IOException {
        int code = connection.getResponseCode();
        if (code == 200) return;
        if (code == 403 || code == 429) throw new IOException("GitHub временно ограничил запросы. Попробуй позже или открой страницу выпусков.");
        throw new IOException("GitHub не вернул сведения о выпуске (HTTP " + code + ").");
    }

    private static String userMessage(Exception error, String fallback) {
        String text = error.getMessage();
        // IO exceptions from the platform can include full paths and signed URLs.
        return error instanceof IOException && text != null && text.matches("(?s).*[А-Яа-яЁё].*") ? text : fallback;
    }

    private boolean hasCanonicalSigner() {
        try {
            PackageInfo installed = activity.getPackageManager().getPackageInfo(activity.getPackageName(), signatureFlag());
            return "io.github.pro007m.rg2".equals(installed.packageName) && canonicalSigner(installed);
        } catch (Exception error) { return false; }
    }

    private void verifyArchive(File apk, UpdateRelease expected) throws Exception {
        if (!apk.isFile() || apk.length() != expected.bytes) throw new IOException("Размер APK не совпал с опубликованным.");
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        try (InputStream input = new java.io.FileInputStream(apk)) {
            byte[] buffer = new byte[65536];
            int count;
            while ((count = input.read(buffer)) != -1) sha.update(buffer, 0, count);
        }
        if (!expected.sha256.equals(hex(sha.digest()))) throw new IOException("Контрольная сумма APK не совпала. Установка остановлена.");

        PackageManager manager = activity.getPackageManager();
        PackageInfo candidate = manager.getPackageArchiveInfo(apk.getAbsolutePath(), signatureFlag());
        PackageInfo installed = manager.getPackageInfo(activity.getPackageName(), signatureFlag());
        if (candidate == null || !activity.getPackageName().equals(candidate.packageName)
                || !expected.version.equals(candidate.versionName) || versionCode(candidate) <= versionCode(installed)
                || !canonicalSigner(installed) || !canonicalSigner(candidate)) {
            throw new IOException("Не удалось подтвердить подпись, пакет и версию APK. Установка остановлена.");
        }
        if (candidate.applicationInfo == null || candidate.applicationInfo.minSdkVersion > Build.VERSION.SDK_INT) {
            throw new IOException("Новая версия несовместима с этой версией Android.");
        }
    }

    @SuppressWarnings("deprecation")
    private static int signatureFlag() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }

    @SuppressWarnings("deprecation")
    private static long versionCode(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    @SuppressWarnings("deprecation")
    private static boolean canonicalSigner(PackageInfo info) throws Exception {
        Signature[] signatures;
        if (Build.VERSION.SDK_INT >= 28) {
            signatures = info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners();
        } else signatures = info.signatures;
        if (signatures == null || signatures.length != 1) return false;
        String pin = hex(MessageDigest.getInstance("SHA-256").digest(signatures[0].toByteArray()));
        return BuildConfig.UPDATE_CERTIFICATE_SHA256.equals(pin);
    }

    private static String hex(byte[] bytes) {
        final char[] alphabet = "0123456789abcdef".toCharArray();
        char[] result = new char[bytes.length * 2];
        for (int i = 0; i < bytes.length; i++) {
            int value = bytes[i] & 255;
            result[2 * i] = alphabet[value >>> 4];
            result[2 * i + 1] = alphabet[value & 15];
        }
        return new String(result);
    }

    private static final class Job {
        private volatile boolean cancelled;
        private volatile HttpsURLConnection connection;

        void ensureActive() throws IOException {
            if (cancelled || Thread.currentThread().isInterrupted()) throw new IOException("Действие отменено.");
        }

        void attach(HttpsURLConnection next) throws IOException {
            connection = next;
            if (cancelled) {
                disconnect(next);
                ensureActive();
            }
        }

        void disconnect(HttpsURLConnection current) {
            current.disconnect();
            if (connection == current) connection = null;
        }

        void cancel() {
            cancelled = true;
            HttpsURLConnection current = connection;
            if (current != null) {
                // Disconnecting a connection can wait for the in-flight socket.
                new Thread(current::disconnect, "twistforge-update-cancel").start();
            }
        }
    }
}
