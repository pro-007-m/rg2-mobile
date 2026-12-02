package io.github.pro007m.rg2;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.net.URI;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Fixed channel and release format for the direct-download build. */
final class UpdateRelease {
    static final String REPOSITORY = "pro-007-m/twistforge-mobile";
    static final String METADATA = "https://api.github.com/repos/" + REPOSITORY + "/releases/latest";
    static final long MAX_BYTES = 192L * 1024 * 1024;
    private static final Pattern VERSION = Pattern.compile("(0|[1-9][0-9]{0,5})\\.(0|[1-9][0-9]{0,5})\\.(0|[1-9][0-9]{0,5})");
    private static final Pattern DIGEST = Pattern.compile("sha256:([a-fA-F0-9]{64})");
    private static final Pattern CDN_PATH = Pattern.compile("/github-production-release-asset(?:-[0-9a-f]{6})?/[0-9]+/[0-9a-fA-F-]{36}");

    final String version;
    final URI download;
    final long bytes;
    final String sha256;

    private UpdateRelease(String version, URI download, long bytes, String sha256) {
        this.version = version;
        this.download = download;
        this.bytes = bytes;
        this.sha256 = sha256;
    }

    static UpdateRelease parse(String json, String installedVersion) throws JSONException, IOException {
        JSONObject release = new JSONObject(json);
        if (!Boolean.FALSE.equals(release.opt("draft")) || !Boolean.FALSE.equals(release.opt("prerelease"))) {
            throw new IOException("Ответ GitHub не содержит стабильного выпуска.");
        }
        String tag = release.getString("tag_name");
        if (!tag.startsWith("v")) throw new IOException("Номер выпуска GitHub не распознан.");
        String version = tag.substring(1);
        if (compareVersions(version, installedVersion) <= 0) return null;

        String name = "TwistForge-Mobile-" + version + ".apk";
        URI expected = URI.create("https://github.com/" + REPOSITORY + "/releases/download/" + tag + "/" + name);
        JSONArray assets = release.getJSONArray("assets");
        UpdateRelease candidate = null;
        for (int i = 0; i < assets.length(); i++) {
            JSONObject item = assets.getJSONObject(i);
            if (!name.equals(item.opt("name"))) continue;
            Matcher digest = DIGEST.matcher(item.optString("digest"));
            long bytes = item.optLong("size", -1);
            if (candidate != null || !"uploaded".equals(item.opt("state")) || !digest.matches()
                    || bytes <= 0 || bytes > MAX_BYTES || !expected.toString().equals(item.opt("browser_download_url"))) {
                throw new IOException("Не удалось подтвердить адрес, размер и контрольную сумму APK.");
            }
            candidate = new UpdateRelease(version, expected, bytes, digest.group(1).toLowerCase(java.util.Locale.ROOT));
        }
        if (candidate == null) throw new IOException("В выпуске пока нет проверяемого APK.");
        return candidate;
    }

    static int compareVersions(String left, String right) throws IOException {
        Matcher a = VERSION.matcher(left), b = VERSION.matcher(right);
        if (!a.matches() || !b.matches()) throw new IOException("Номер версии не распознан.");
        for (int i = 1; i <= 3; i++) {
            int order = Integer.compare(Integer.parseInt(a.group(i)), Integer.parseInt(b.group(i)));
            if (order != 0) return order;
        }
        return 0;
    }

    boolean allowsRedirect(URI uri) {
        if (!"https".equals(uri.getScheme()) || uri.getRawUserInfo() != null || uri.getPort() != -1
                || uri.getRawFragment() != null || uri.getHost() == null) return false;
        String host = uri.getHost();
        if ("github.com".equals(host)) return download.equals(uri);
        return ("release-assets.githubusercontent.com".equals(host) || "objects.githubusercontent.com".equals(host))
            && uri.getRawPath() != null && CDN_PATH.matcher(uri.getRawPath()).matches();
    }
}
