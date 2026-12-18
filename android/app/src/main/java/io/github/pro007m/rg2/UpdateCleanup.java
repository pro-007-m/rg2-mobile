package io.github.pro007m.rg2;

import java.io.File;
import java.io.IOException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only the two private directories used by AndroidUpdater. No shared downloads. */
final class UpdateCleanup {
    private static final Pattern APK = Pattern.compile("TwistForge-Mobile-([0-9.]+)\\.apk");
    private static final Pattern PART = Pattern.compile("download--?[0-9]+\\.apk");
    private static final long DAY = 24 * 60 * 60 * 1000L;

    private UpdateCleanup() { }

    static void prune(File appCache, String installed, long now) {
        try {
            File cache = appCache.getCanonicalFile();
            pruneFolder(new File(cache, "verified-update"), installed, now, false);
            pruneFolder(new File(cache, "update-staging"), installed, now, true);
        } catch (IOException | SecurityException ignored) {
            // Best effort only. Updates and normal startup must remain usable.
        }
    }

    private static void pruneFolder(File dir, String installed, long now, boolean staging) throws IOException {
        if (!dir.equals(dir.getCanonicalFile())) return;
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File file : files) {
            try {
                if (!file.isFile() || !file.equals(file.getCanonicalFile())) continue;
                if (staging) {
                    long modified = file.lastModified();
                    if (modified == 0 || modified > now - DAY || !PART.matcher(file.getName()).matches()) continue;
                } else {
                    Matcher apk = APK.matcher(file.getName());
                    if (!apk.matches() || UpdateRelease.compareVersions(apk.group(1), installed) > 0) continue;
                }
                file.delete();
            } catch (IOException | SecurityException ignored) {
                // Unexpected names, missing files and locked files can be skipped.
            }
        }
    }
}
