package com.coupleconnect.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.coupleconnect.common.NotificationDeliveryStatus;
import com.coupleconnect.dto.response.NotificationResponse;
import com.coupleconnect.repository.DeviceRepository;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class FcmPushServiceTest {

    @Test
    void skipsDispatchCleanlyWhenFcmIsDisabled() {
        DeviceRepository deviceRepository = mock(DeviceRepository.class);
        FcmPushService service = new FcmPushService(deviceRepository, false, "");
        service.init();

        assertThat(service.isReady()).isFalse();
        NotificationDeliveryStatus status = service.dispatchNotification(
                UUID.randomUUID(),
                new NotificationResponse(
                        UUID.randomUUID(),
                        "WAKEUP_CALL",
                        "Goi day",
                        "Day thoi!",
                        false,
                        Instant.parse("2026-12-05T00:00:00Z")
                )
        );
        assertThat(status).isEqualTo(NotificationDeliveryStatus.SKIPPED);
        assertThat(service.dispatchSilentSyncWakeup(UUID.randomUUID(), "partner_dashboard_view"))
                .isEqualTo(NotificationDeliveryStatus.SKIPPED);
    }

    @Test
    void decodesRawJsonAndBase64CredentialStreams() throws Exception {
        String sampleJson = "{\"type\":\"service_account\",\"project_id\":\"demo\"}";
        try (var rawStream = FcmPushService.openCredentialsStream(sampleJson)) {
            assertThat(new String(rawStream.readAllBytes(), StandardCharsets.UTF_8)).isEqualTo(sampleJson);
        }

        String base64 = Base64.getEncoder().encodeToString(sampleJson.getBytes(StandardCharsets.UTF_8));
        try (var decodedStream = FcmPushService.openCredentialsStream(base64)) {
            assertThat(new String(decodedStream.readAllBytes(), StandardCharsets.UTF_8)).isEqualTo(sampleJson);
        }
    }
}
