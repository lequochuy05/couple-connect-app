package com.coupleconnect.service;

import com.coupleconnect.dto.response.AppVersionResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class AppVersionService {

    private static final Logger log = LoggerFactory.getLogger(AppVersionService.class);
    private static final Pattern TAG_VERSION_PATTERN =
            Pattern.compile("^v?(\\d+\\.\\d+\\.\\d+)(?:\\+(\\d+))?.*$", Pattern.CASE_INSENSITIVE);
    private static final Pattern BODY_BUILD_PATTERN =
            Pattern.compile("versionCode\\s*[:=]\\s*(\\d+)", Pattern.CASE_INSENSITIVE);
    private static final Pattern APK_HREF_PATTERN =
            Pattern.compile("href=\"([^\"]+\\.apk)\"", Pattern.CASE_INSENSITIVE);
    private static final Duration CACHE_TTL = Duration.ofMinutes(5);
    private static final Duration NEGATIVE_CACHE_TTL = Duration.ofMinutes(1);

    private record CachedRelease(AppVersionResponse response, Instant expiresAt) {
    }

    private record ParsedTagMeta(String versionName, int versionCode) {
    }

    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final int configuredVersionCode;
    private final String configuredVersionName;
    private final String configuredApkUrl;
    private final String configuredReleaseNotes;
    private final boolean configuredMandatory;
    private final String githubRepo;
    private final HttpClient httpClient;
    private final HttpClient noRedirectHttpClient;
    private final AtomicReference<CachedRelease> cache = new AtomicReference<>();

    public AppVersionService(
            ObjectMapper objectMapper,
            Clock clock,
            @Value("${app.release.version-code:0}") int configuredVersionCode,
            @Value("${app.release.version-name:}") String configuredVersionName,
            @Value("${app.release.apk-url:}") String configuredApkUrl,
            @Value("${app.release.release-notes:}") String configuredReleaseNotes,
            @Value("${app.release.mandatory:false}") boolean configuredMandatory,
            @Value("${app.release.github-repo:lequochuy05/couple-connect-app}") String githubRepo
    ) {
        this.objectMapper = objectMapper;
        this.clock = clock;
        this.configuredVersionCode = configuredVersionCode;
        this.configuredVersionName = configuredVersionName != null ? configuredVersionName.trim() : "";
        this.configuredApkUrl = configuredApkUrl != null ? configuredApkUrl.trim() : "";
        this.configuredReleaseNotes = configuredReleaseNotes != null ? configuredReleaseNotes.trim() : "";
        this.configuredMandatory = configuredMandatory;
        this.githubRepo = githubRepo != null ? githubRepo.trim() : "";
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
        this.noRedirectHttpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
    }

    public AppVersionResponse getLatestVersion() {
        Instant now = clock.instant();
        if (!configuredApkUrl.isBlank() && configuredVersionCode > 0) {
            return new AppVersionResponse(
                    configuredVersionCode,
                    configuredVersionName.isBlank() ? "0.3.0" : configuredVersionName,
                    configuredApkUrl,
                    configuredReleaseNotes.isBlank() ? null : configuredReleaseNotes,
                    configuredMandatory,
                    now
            );
        }

        CachedRelease cached = cache.get();
        if (cached != null && now.isBefore(cached.expiresAt())) {
            return cached.response();
        }

        AppVersionResponse fetched = fetchLatestFromGitHub(now);
        if (fetched != null) {
            cache.set(new CachedRelease(fetched, now.plus(CACHE_TTL)));
            return fetched;
        }

        AppVersionResponse fallback = new AppVersionResponse(
                Math.max(configuredVersionCode, 3),
                configuredVersionName.isBlank() ? "0.3.0" : configuredVersionName,
                null,
                null,
                false,
                now
        );
        cache.set(new CachedRelease(fallback, now.plus(NEGATIVE_CACHE_TTL)));
        return fallback;
    }

    private AppVersionResponse fetchLatestFromGitHub(Instant now) {
        if (githubRepo.isBlank() || !githubRepo.contains("/")) {
            return null;
        }
        try {
            String url = "https://api.github.com/repos/" + githubRepo + "/releases/latest";
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(6))
                    .header("Accept", "application/vnd.github+json")
                    .header("User-Agent", "couple-connect-backend")
                    .GET()
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 200) {
                AppVersionResponse parsed = parseGitHubReleaseJson(response.body(), now);
                if (parsed != null) {
                    return parsed;
                }
            } else {
                log.warn("GitHub API releases/latest returned status={}, falling back to GitHub web release",
                        response.statusCode());
            }
        } catch (Exception ex) {
            log.warn("Unable to fetch latest GitHub API release for repo={}, trying web fallback",
                    githubRepo, ex);
        }
        return fetchLatestFromGitHubWeb(now);
    }

    private AppVersionResponse fetchLatestFromGitHubWeb(Instant now) {
        try {
            String latestUrl = "https://github.com/" + githubRepo + "/releases/latest";
            HttpRequest redirectReq = HttpRequest.newBuilder()
                    .uri(URI.create(latestUrl))
                    .timeout(Duration.ofSeconds(6))
                    .header("User-Agent", "couple-connect-backend")
                    .GET()
                    .build();
            HttpResponse<Void> redirectResp = noRedirectHttpClient.send(
                    redirectReq, HttpResponse.BodyHandlers.discarding());
            String location = redirectResp.headers().firstValue("location").orElse("");
            String tagName = extractTagFromReleaseLocation(location);
            if (tagName == null || tagName.isBlank()) {
                return null;
            }

            String encodedTag = URLEncoder.encode(tagName, StandardCharsets.UTF_8);
            String assetsUrl = "https://github.com/" + githubRepo + "/releases/expanded_assets/" + encodedTag;
            HttpRequest assetsReq = HttpRequest.newBuilder()
                    .uri(URI.create(assetsUrl))
                    .timeout(Duration.ofSeconds(6))
                    .header("User-Agent", "couple-connect-backend")
                    .GET()
                    .build();
            HttpResponse<String> assetsResp = httpClient.send(assetsReq, HttpResponse.BodyHandlers.ofString());
            if (assetsResp.statusCode() != 200) {
                log.warn("GitHub web expanded_assets returned status={} for tag={}",
                        assetsResp.statusCode(), tagName);
                return null;
            }
            return parseGitHubWebRelease(tagName, assetsResp.body(), now);
        } catch (Exception ex) {
            log.warn("GitHub web release fallback failed for repo={}", githubRepo, ex);
            return null;
        }
    }

    static String extractTagFromReleaseLocation(String location) {
        if (location == null || location.isBlank()) {
            return null;
        }
        String marker = "/releases/tag/";
        int idx = location.indexOf(marker);
        if (idx < 0) {
            return null;
        }
        String raw = location.substring(idx + marker.length()).trim();
        int queryIdx = raw.indexOf('?');
        if (queryIdx >= 0) {
            raw = raw.substring(0, queryIdx);
        }
        if (raw.isBlank()) {
            return null;
        }
        return URLDecoder.decode(raw.replace("+", "%2B"), StandardCharsets.UTF_8);
    }

    AppVersionResponse parseGitHubWebRelease(String tagName, String expandedAssetsHtml, Instant publishedAt) {
        if (tagName == null || tagName.isBlank() || expandedAssetsHtml == null) {
            return null;
        }
        Matcher hrefMatcher = APK_HREF_PATTERN.matcher(expandedAssetsHtml);
        if (!hrefMatcher.find()) {
            return null;
        }
        String href = hrefMatcher.group(1);
        String apkUrl = href.startsWith("http") ? href : "https://github.com" + href;
        ParsedTagMeta meta = resolveTagMetadata(tagName, "");
        return new AppVersionResponse(
                meta.versionCode(),
                meta.versionName(),
                apkUrl,
                "Phiên bản mới Couple Connect v" + meta.versionName() + " đã sẵn sàng.",
                false,
                publishedAt
        );
    }

    private static ParsedTagMeta resolveTagMetadata(String tagName, String body) {
        String versionName = "0.3.0";
        int versionCode = 0;

        Matcher tagMatcher = TAG_VERSION_PATTERN.matcher(tagName.trim());
        if (tagMatcher.matches()) {
            versionName = tagMatcher.group(1);
            String buildPart = tagMatcher.group(2);
            if (buildPart != null && !buildPart.isBlank()) {
                versionCode = Integer.parseInt(buildPart);
            }
        } else if (!tagName.isBlank()) {
            String trimmed = tagName.trim();
            versionName = trimmed.startsWith("v") ? trimmed.substring(1) : trimmed;
        }

        if (versionCode <= 0 && body != null && !body.isBlank()) {
            Matcher bodyMatcher = BODY_BUILD_PATTERN.matcher(body);
            if (bodyMatcher.find()) {
                versionCode = Integer.parseInt(bodyMatcher.group(1));
            }
        }

        if (versionCode <= 0) {
            versionCode = deriveFallbackVersionCode(versionName);
        }

        return new ParsedTagMeta(versionName, versionCode);
    }

    AppVersionResponse parseGitHubReleaseJson(String jsonBody, Instant fallbackInstant) {
        try {
            JsonNode root = objectMapper.readTree(jsonBody);
            String tagName = root.path("tag_name").asText("").trim();
            String body = root.path("body").asText("").trim();
            String publishedStr = root.path("published_at").asText("").trim();

            ParsedTagMeta meta = resolveTagMetadata(tagName, body);

            String apkUrl = null;
            JsonNode assets = root.path("assets");
            if (assets.isArray()) {
                for (JsonNode asset : assets) {
                    String name = asset.path("name").asText("").toLowerCase();
                    if (name.endsWith(".apk")) {
                        apkUrl = asset.path("browser_download_url").asText(null);
                        break;
                    }
                }
            }

            Instant publishedAt = fallbackInstant;
            if (!publishedStr.isBlank()) {
                try {
                    publishedAt = Instant.parse(publishedStr);
                } catch (Exception ignored) {
                }
            }

            boolean mandatory = body.contains("[MANDATORY]");
            return new AppVersionResponse(
                    meta.versionCode(),
                    meta.versionName(),
                    apkUrl,
                    body.isBlank() ? null : body,
                    mandatory,
                    publishedAt
            );
        } catch (Exception ex) {
            log.warn("Failed parsing GitHub release JSON", ex);
            return null;
        }
    }

    private static int deriveFallbackVersionCode(String semver) {
        String[] parts = semver.split("\\.");
        if (parts.length < 3) {
            return 1;
        }
        try {
            int major = Integer.parseInt(parts[0].replaceAll("\\D", ""));
            int minor = Integer.parseInt(parts[1].replaceAll("\\D", ""));
            int patch = Integer.parseInt(parts[2].replaceAll("\\D", ""));
            return major * 10000 + minor * 100 + patch;
        } catch (Exception ex) {
            return 1;
        }
    }
}
