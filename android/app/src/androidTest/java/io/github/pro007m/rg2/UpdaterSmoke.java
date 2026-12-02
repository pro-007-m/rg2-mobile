package io.github.pro007m.rg2;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.net.URI;

/** Checks the exact updater parser running with the installed APK on the device. */
final class UpdaterSmoke {
    private static final String APK = "TwistForge-Mobile-1.10.0.apk";
    private static final String URL = "https://github.com/pro-007-m/twistforge-mobile/releases/download/v1.10.0/" + APK;
    private static final String DIGEST = "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    static JSONObject verifyPolicy() throws Exception {
        JSONObject asset = new JSONObject().put("name", APK).put("browser_download_url", URL)
            .put("state", "uploaded").put("digest", DIGEST).put("size", 31000000);
        UpdateRelease candidate = UpdateRelease.parse(release(new JSONArray().put(asset)), "1.9.9");
        require(candidate != null && "1.10.0".equals(candidate.version) && URL.equals(candidate.download.toString())
            && candidate.sha256.equals(DIGEST.substring(7)) && candidate.bytes == 31000000, "Valid newer APK not selected");
        require(UpdateRelease.parse(release(new JSONArray().put(asset)), "1.10.0") == null, "Same version offered");
        require(UpdateRelease.parse(release(new JSONArray().put(asset)), "2.0.0") == null, "Downgrade offered");
        reject(release(new JSONArray()), "Missing APK");
        reject(release(new JSONArray().put(asset).put(asset)), "Duplicate APK");
        reject(release(new JSONArray().put(new JSONObject(asset.toString()).put("digest", ""))), "Missing digest");
        reject(release(new JSONArray().put(new JSONObject(asset.toString()).put("size", Long.MAX_VALUE))), "Oversized APK");
        reject(release(new JSONArray().put(new JSONObject(asset.toString()).put("browser_download_url", "https://github.com/someone/other/" + APK))), "Different release repository");
        reject(new JSONObject(release(new JSONArray().put(asset))).put("prerelease", true).toString(), "Preview release");
        String path = "/github-production-release-asset/123456/12345678-9abc-4def-8abc-123456789abc";
        require(candidate.allowsRedirect(URI.create("https://release-assets.githubusercontent.com" + path + "?sig=example")), "Expected asset CDN rejected");
        for (String bad : new String[]{"https://example.test" + path, "http://release-assets.githubusercontent.com" + path,
                "https://release-assets.githubusercontent.com:8888" + path, "https://release-assets.githubusercontent.com@evil.example" + path,
                "https://release-assets.githubusercontent.com/not-a-release.zip", URL + "?spoof=1", URL + "#spoof"}) {
            require(!candidate.allowsRedirect(URI.create(bad)), "Unsupported redirected URL accepted");
        }
        return new JSONObject().put("releasePolicyPassed", true).put("validAssetAccepted", true).put("invalidAssetsRejected", true)
            .put("downgradeRejected", true).put("offChannelRedirectsRejected", true);
    }

    private static String release(JSONArray assets) throws Exception {
        return new JSONObject().put("tag_name", "v1.10.0").put("draft", false)
            .put("prerelease", false).put("assets", assets).toString();
    }

    private static void reject(String input, String label) throws Exception {
        try { UpdateRelease.parse(input, "1.9.9"); }
        catch (IOException expected) { return; }
        throw new AssertionError(label + " was accepted");
    }

    private static void require(boolean condition, String reason) {
        if (!condition) throw new AssertionError(reason);
    }
}
