package com.coupleconnect.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.coupleconnect.dto.response.AppVersionResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class AppVersionServiceTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final Clock fixedClock = Clock.fixed(Instant.parse("2026-12-05T02:00:00Z"), ZoneOffset.UTC);

    @Test
    void returnsExplicitEnvReleaseWhenApkUrlAndVersionCodeAreConfigured() {
        AppVersionService service = new AppVersionService(
                objectMapper,
                fixedClock,
                5,
                "0.5.0",
                "https://github.com/lequochuy05/couple-connect-app/releases/download/v0.5.0/app-release.apk",
                "Fix alarm & update check",
                true,
                "lequochuy05/couple-connect-app"
        );

        AppVersionResponse res = service.getLatestVersion();
        assertThat(res.latestVersionCode()).isEqualTo(5);
        assertThat(res.latestVersionName()).isEqualTo("0.5.0");
        assertThat(res.apkUrl()).endsWith("app-release.apk");
        assertThat(res.mandatory()).isTrue();
    }

    @Test
    void parsesGitHubReleaseTagWithBuildNumberAndApkAsset() {
        AppVersionService service = new AppVersionService(
                objectMapper,
                fixedClock,
                0,
                "",
                "",
                "",
                false,
                ""
        );

        String githubJson = """
                {
                  "tag_name": "v0.3.1+7",
                  "body": "[MANDATORY] Ban cap nhat FCM & tu dong tai APK",
                  "published_at": "2026-12-05T01:30:00Z",
                  "assets": [
                    {
                      "name": "couple-connect-v0.3.1.apk",
                      "browser_download_url": "https://github.com/lequochuy05/couple-connect-app/releases/download/v0.3.1+7/couple-connect-v0.3.1.apk"
                    }
                  ]
                }
                """;

        AppVersionResponse parsed = service.parseGitHubReleaseJson(githubJson, fixedClock.instant());
        assertThat(parsed).isNotNull();
        assertThat(parsed.latestVersionCode()).isEqualTo(7);
        assertThat(parsed.latestVersionName()).isEqualTo("0.3.1");
        assertThat(parsed.apkUrl()).contains("couple-connect-v0.3.1.apk");
        assertThat(parsed.mandatory()).isTrue();
        assertThat(parsed.publishedAt()).isEqualTo(Instant.parse("2026-12-05T01:30:00Z"));
    }

    @Test
    void fallsBackGracefullyWhenGitHubRepoIsEmpty() {
        AppVersionService service = new AppVersionService(
                objectMapper,
                fixedClock,
                0,
                "",
                "",
                "",
                false,
                ""
        );

        AppVersionResponse res = service.getLatestVersion();
        assertThat(res.latestVersionCode()).isEqualTo(3);
        assertThat(res.latestVersionName()).isEqualTo("0.3.0");
        assertThat(res.apkUrl()).isNull();
    }

    @Test
    void extractsTagAndApkHrefFromGitHubWebReleaseFallback() {
        AppVersionService service = new AppVersionService(
                objectMapper,
                fixedClock,
                0,
                "",
                "",
                "",
                false,
                ""
        );

        String tag = AppVersionService.extractTagFromReleaseLocation(
                "https://github.com/lequochuy05/couple-connect-app/releases/tag/v0.3.0%2B3"
        );
        assertThat(tag).isEqualTo("v0.3.0+3");
        assertThat(AppVersionService.extractTagFromReleaseLocation(
                "https://github.com/lequochuy05/couple-connect-app/releases/tag/v0.3.0+3"
        )).isEqualTo("v0.3.0+3");

        String html = """
                <a href="/lequochuy05/couple-connect-app/releases/download/v0.3.0%2B3/couple-connect-v0.3.0.apk">
                  couple-connect-v0.3.0.apk
                </a>
                """;
        AppVersionResponse parsed = service.parseGitHubWebRelease(tag, html, fixedClock.instant());
        assertThat(parsed).isNotNull();
        assertThat(parsed.latestVersionCode()).isEqualTo(3);
        assertThat(parsed.latestVersionName()).isEqualTo("0.3.0");
        assertThat(parsed.apkUrl()).isEqualTo(
                "https://github.com/lequochuy05/couple-connect-app/releases/download/v0.3.0%2B3/couple-connect-v0.3.0.apk"
        );
    }
}
