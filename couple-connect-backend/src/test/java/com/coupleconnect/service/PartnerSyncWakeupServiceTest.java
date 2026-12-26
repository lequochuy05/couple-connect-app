package com.coupleconnect.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.DeviceEntity;
import com.coupleconnect.repository.DeviceRepository;
import com.coupleconnect.websocket.RealtimeLocationSocketHandler;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class PartnerSyncWakeupServiceTest {

    @Test
    void skipsWhenUnpairedAndWhenPartnerSyncedRecently() {
        CoupleAuthorizationService auth = mock(CoupleAuthorizationService.class);
        DeviceRepository deviceRepo = mock(DeviceRepository.class);
        FcmPushService fcm = mock(FcmPushService.class);
        RealtimeLocationSocketHandler ws = mock(RealtimeLocationSocketHandler.class);

        UUID selfId = UUID.randomUUID();
        UUID partnerId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-26T12:00:00Z");
        Clock clock = Clock.fixed(now, ZoneOffset.UTC);

        PartnerSyncWakeupService service = new PartnerSyncWakeupService(
                auth, deviceRepo, fcm, ws, clock, Runnable::run);

        when(auth.findActivePair(selfId)).thenReturn(Optional.empty());
        assertThat(service.requestPartnerSyncIfStale(selfId, false)).isFalse();
        verify(ws, never()).pushSyncTelemetryRequest(partnerId, "partner_dashboard_view");

        CouplePairEntity pair = new CouplePairEntity();
        pair.setUserAId(selfId);
        pair.setUserBId(partnerId);
        when(auth.findActivePair(selfId)).thenReturn(Optional.of(pair));

        DeviceEntity freshDevice = new DeviceEntity();
        freshDevice.setLastSyncAt(now.minus(Duration.ofSeconds(90)));
        when(deviceRepo.findFirstByUserIdAndActiveTrueOrderByLastSyncAtDesc(partnerId))
                .thenReturn(Optional.of(freshDevice));

        assertThat(service.requestPartnerSyncIfStale(selfId, false)).isFalse();
        verify(ws, never()).pushSyncTelemetryRequest(partnerId, "partner_dashboard_view");
        verify(fcm, never()).dispatchSilentSyncWakeup(partnerId, "partner_dashboard_view");
    }

    @Test
    void dispatchesWsAndFcmWhenStaleAndEnforcesCooldowns() {
        CoupleAuthorizationService auth = mock(CoupleAuthorizationService.class);
        DeviceRepository deviceRepo = mock(DeviceRepository.class);
        FcmPushService fcm = mock(FcmPushService.class);
        RealtimeLocationSocketHandler ws = mock(RealtimeLocationSocketHandler.class);

        UUID selfId = UUID.randomUUID();
        UUID partnerId = UUID.randomUUID();
        Instant base = Instant.parse("2026-12-26T12:00:00Z");
        AtomicReference<Instant> currentInstant = new AtomicReference<>(base);
        Clock mutableClock = new Clock() {
            @Override
            public ZoneOffset getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(java.time.ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return currentInstant.get();
            }
        };

        CouplePairEntity pair = new CouplePairEntity();
        pair.setUserAId(selfId);
        pair.setUserBId(partnerId);
        when(auth.findActivePair(selfId)).thenReturn(Optional.of(pair));

        DeviceEntity staleDevice = new DeviceEntity();
        staleDevice.setLastSyncAt(base.minus(Duration.ofHours(2)));
        when(deviceRepo.findFirstByUserIdAndActiveTrueOrderByLastSyncAtDesc(partnerId))
                .thenReturn(Optional.of(staleDevice));

        PartnerSyncWakeupService service = new PartnerSyncWakeupService(
                auth, deviceRepo, fcm, ws, mutableClock, Runnable::run);

        // First auto wakeup succeeds
        assertThat(service.requestPartnerSyncIfStale(selfId, false)).isTrue();
        verify(ws, times(1)).pushSyncTelemetryRequest(partnerId, "partner_dashboard_view");
        verify(fcm, times(1)).dispatchSilentSyncWakeup(partnerId, "partner_dashboard_view");

        // Second auto wakeup within 5m cooldown is suppressed
        currentInstant.set(base.plus(Duration.ofMinutes(2)));
        assertThat(service.requestPartnerSyncIfStale(selfId, false)).isFalse();

        // Forced manual wakeup after 2m (>60s cooldown) succeeds
        assertThat(service.requestPartnerSyncIfStale(selfId, true)).isTrue();
        verify(ws, times(1)).pushSyncTelemetryRequest(partnerId, "partner_manual_refresh");
        verify(fcm, times(1)).dispatchSilentSyncWakeup(partnerId, "partner_manual_refresh");

        // Repeated forced wakeup within 60s is suppressed
        currentInstant.set(base.plus(Duration.ofMinutes(2)).plus(Duration.ofSeconds(30)));
        assertThat(service.requestPartnerSyncIfStale(selfId, true)).isFalse();

        // Forced wakeup after 60s succeeds again
        currentInstant.set(base.plus(Duration.ofMinutes(3)).plus(Duration.ofSeconds(5)));
        assertThat(service.requestPartnerSyncIfStale(selfId, true)).isTrue();
        verify(ws, times(2)).pushSyncTelemetryRequest(partnerId, "partner_manual_refresh");
        verify(fcm, times(2)).dispatchSilentSyncWakeup(partnerId, "partner_manual_refresh");

        // Auto wakeup after 5m since last wakeup succeeds
        currentInstant.set(base.plus(Duration.ofMinutes(8)).plus(Duration.ofSeconds(10)));
        assertThat(service.requestPartnerSyncIfStale(selfId, false)).isTrue();
        verify(ws, times(2)).pushSyncTelemetryRequest(partnerId, "partner_dashboard_view");
        verify(fcm, times(2)).dispatchSilentSyncWakeup(partnerId, "partner_dashboard_view");
    }
}
