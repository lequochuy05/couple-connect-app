package com.coupleconnect.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.coupleconnect.common.CoupleStatus;
import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.DevicePermissionEntity;
import com.coupleconnect.entity.GeofenceEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.GeofenceRepository;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class GeofenceServiceTest {

    @Test
    void evaluatesBaselineEnterHysteresisAndCooldownTransitions() {
        GeofenceRepository geofenceRepository = mock(GeofenceRepository.class);
        UserService userService = mock(UserService.class);
        CoupleAuthorizationService authorizationService = mock(CoupleAuthorizationService.class);
        NotificationService notificationService = mock(NotificationService.class);
        DomainDtoMapper mapper = mock(DomainDtoMapper.class);

        GeofenceService service = new GeofenceService(
                geofenceRepository,
                userService,
                authorizationService,
                notificationService,
                mapper
        );

        UserEntity actor = new UserEntity();
        actor.setDisplayName("Huy");
        UUID actorId = actor.getId();
        UUID partnerId = UUID.randomUUID();

        CouplePairEntity pair = new CouplePairEntity();
        pair.setUserAId(actorId);
        pair.setUserBId(partnerId);
        pair.setStatus(CoupleStatus.ACTIVE);

        DevicePermissionEntity perm = new DevicePermissionEntity();
        perm.setUserId(actorId);
        perm.setLocationSharingEnabled(true);
        perm.setGeofenceAlertsEnabled(true);

        GeofenceEntity homeFence = new GeofenceEntity();
        homeFence.setUserId(partnerId);
        homeFence.setLabel("Nhà");
        homeFence.setLatitude(10.7769);
        homeFence.setLongitude(106.7009);
        homeFence.setRadiusMeters(100.0);
        homeFence.setNotifyOnEnter(true);
        homeFence.setNotifyOnExit(true);
        homeFence.setActive(true);

        when(authorizationService.findActivePair(actorId)).thenReturn(Optional.of(pair));
        when(authorizationService.getLatestPermissions(actorId)).thenReturn(Optional.of(perm));
        when(geofenceRepository.findByUserIdInAndActiveTrueOrderByCreatedAtDesc(List.of(actorId, partnerId)))
                .thenReturn(List.of(homeFence));
        when(userService.requireActiveUser(actorId)).thenReturn(actor);

        Instant t0 = Instant.parse("2026-12-05T02:00:00Z");

        // 1. Initial sample outside (~233m away): records silent baseline, no notification
        service.evaluateTransitionsForLocation(actorId, 10.7790, 106.7009, t0);
        assertThat(homeFence.getMemberInside().get(actorId.toString())).isFalse();
        verify(notificationService, never()).createNotification(any(), any(), any(), any(), any(), any(), any(), any());

        // 2. Move inside center -> fires GEOFENCE_ENTER
        Instant enterTime = t0.plusSeconds(10);
        service.evaluateTransitionsForLocation(actorId, 10.7769, 106.7009, enterTime);
        assertThat(homeFence.getMemberInside().get(actorId.toString())).isTrue();

        ArgumentCaptor<String> titleCaptor = ArgumentCaptor.forClass(String.class);
        verify(notificationService, times(1)).createNotification(
                eq(partnerId),
                eq(actorId),
                eq(pair.getId()),
                eq("GEOFENCE_ENTER"),
                eq("geofenceAlerts"),
                titleCaptor.capture(),
                any(),
                any()
        );
        assertThat(titleCaptor.getValue()).isEqualTo("Huy đã về tới \"Nhà\" \uD83C\uDFE0");

        // 3. Slight GPS drift (~116m > 100m enterRadius, < 135m exitRadius) long after cooldown -> hysteresis prevents EXIT
        service.evaluateTransitionsForLocation(actorId, 10.77795, 106.7009, enterTime.plusSeconds(250));
        assertThat(homeFence.getMemberInside().get(actorId.toString())).isTrue();
        verify(notificationService, times(1)).createNotification(any(), any(), any(), any(), any(), any(), any(), any());

        // 4. Far outside (~233m >= 135m) within 180s cooldown -> blocked by cooldown
        service.evaluateTransitionsForLocation(actorId, 10.7790, 106.7009, enterTime.plusSeconds(60));
        assertThat(homeFence.getMemberInside().get(actorId.toString())).isTrue();
        verify(notificationService, times(1)).createNotification(any(), any(), any(), any(), any(), any(), any(), any());

        // 5. Far outside after 180s cooldown -> fires GEOFENCE_EXIT
        service.evaluateTransitionsForLocation(actorId, 10.7790, 106.7009, enterTime.plusSeconds(200));
        assertThat(homeFence.getMemberInside().get(actorId.toString())).isFalse();

        ArgumentCaptor<String> exitTitleCaptor = ArgumentCaptor.forClass(String.class);
        verify(notificationService, times(1)).createNotification(
                eq(partnerId),
                eq(actorId),
                eq(pair.getId()),
                eq("GEOFENCE_EXIT"),
                eq("geofenceAlerts"),
                exitTitleCaptor.capture(),
                any(),
                any()
        );
        assertThat(exitTitleCaptor.getValue()).isEqualTo("Huy đã rời khỏi \"Nhà\" \uD83D\uDEB6");
    }
}
