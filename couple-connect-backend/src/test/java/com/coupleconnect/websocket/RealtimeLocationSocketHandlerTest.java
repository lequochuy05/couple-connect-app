package com.coupleconnect.websocket;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.coupleconnect.common.LocationSource;
import com.coupleconnect.dto.response.LocationPointResponse;
import com.coupleconnect.dto.response.NotificationResponse;
import com.coupleconnect.dto.response.PartnerBatteryStatusResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

class RealtimeLocationSocketHandlerTest {

    @Test
    void handlesPingAndPushesPartnerLocationUpdateWithSpeed() throws Exception {
        ObjectMapper mapper = new ObjectMapper().registerModule(new JavaTimeModule());
        RealtimeLocationSocketHandler handler = new RealtimeLocationSocketHandler(mapper);

        UUID partnerId = UUID.randomUUID();
        WebSocketSession session = mock(WebSocketSession.class);
        when(session.getId()).thenReturn("ws-1");
        when(session.isOpen()).thenReturn(true);
        when(session.getAttributes()).thenReturn(Map.of(RealtimeLocationSocketHandler.ATTR_USER_ID, partnerId));

        handler.afterConnectionEstablished(session);
        handler.handleTextMessage(session, new TextMessage("PING"));

        LocationPointResponse point = new LocationPointResponse(
                10.7769,
                106.7009,
                8.5,
                6.2,
                LocationSource.FOREGROUND,
                Instant.parse("2026-12-04T11:30:00Z")
        );
        handler.pushPartnerLocation(partnerId, point);
        handler.pushPartnerNotification(partnerId, new NotificationResponse(
                UUID.randomUUID(),
                "BEDTIME_REMINDER",
                "Nhắc đi ngủ từ Huy",
                "Ngủ sớm đi nha",
                false,
                Instant.parse("2026-12-04T11:31:00Z")
        ));
        handler.pushPartnerNotification(partnerId, new NotificationResponse(
                UUID.randomUUID(),
                "WAKEUP_CALL",
                "Gọi dậy từ Huy",
                "Dậy thôi nào!",
                false,
                Instant.parse("2026-12-04T11:32:00Z")
        ));
        handler.pushPartnerBattery(partnerId, new PartnerBatteryStatusResponse(
                85,
                true,
                Instant.parse("2026-12-04T11:33:00Z")
        ));
        boolean syncSent = handler.pushSyncTelemetryRequest(partnerId, "partner_manual_refresh");
        assertThat(syncSent).isTrue();
        assertThat(handler.pushSyncTelemetryRequest(UUID.randomUUID(), "partner_manual_refresh")).isFalse();

        ArgumentCaptor<TextMessage> captor = ArgumentCaptor.forClass(TextMessage.class);
        verify(session, org.mockito.Mockito.times(6)).sendMessage(captor.capture());

        assertThat(captor.getAllValues().get(0).getPayload()).isEqualTo("PONG");
        String locJson = captor.getAllValues().get(1).getPayload();
        assertThat(locJson).contains("PARTNER_LOCATION_UPDATE");
        assertThat(locJson).contains("10.7769");
        assertThat(locJson).contains("6.2");

        String notifJson = captor.getAllValues().get(2).getPayload();
        assertThat(notifJson).contains("PARTNER_NOTIFICATION");
        assertThat(notifJson).contains("BEDTIME_REMINDER");
        assertThat(notifJson).contains("Ngủ sớm đi nha");

        String wakeUpJson = captor.getAllValues().get(3).getPayload();
        assertThat(wakeUpJson).contains("PARTNER_NOTIFICATION");
        assertThat(wakeUpJson).contains("WAKEUP_CALL");
        assertThat(wakeUpJson).contains("Dậy thôi nào!");

        String batteryJson = captor.getAllValues().get(4).getPayload();
        assertThat(batteryJson).contains("PARTNER_BATTERY_UPDATE");
        assertThat(batteryJson).contains("85");
        assertThat(batteryJson).contains("true");

        String syncJson = captor.getAllValues().get(5).getPayload();
        assertThat(syncJson).contains("SYNC_TELEMETRY_REQUEST");
        assertThat(syncJson).contains("partner_manual_refresh");
    }
}
