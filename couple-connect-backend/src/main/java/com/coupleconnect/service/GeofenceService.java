package com.coupleconnect.service;

import com.coupleconnect.common.HaversineUtil;
import com.coupleconnect.dto.request.CreateGeofenceRequest;
import com.coupleconnect.dto.request.GeofenceEventRequest;
import com.coupleconnect.dto.response.GeofenceResponse;
import com.coupleconnect.entity.DevicePermissionEntity;
import com.coupleconnect.entity.GeofenceEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.exception.ResourceNotFoundException;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.GeofenceRepository;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class GeofenceService {

    private static final long TRANSITION_COOLDOWN_SECONDS = 180L;

    private final GeofenceRepository geofenceRepository;
    private final UserService userService;
    private final CoupleAuthorizationService authorizationService;
    private final NotificationService notificationService;
    private final DomainDtoMapper mapper;

    public GeofenceService(
            GeofenceRepository geofenceRepository,
            UserService userService,
            CoupleAuthorizationService authorizationService,
            NotificationService notificationService,
            DomainDtoMapper mapper
    ) {
        this.geofenceRepository = geofenceRepository;
        this.userService = userService;
        this.authorizationService = authorizationService;
        this.notificationService = notificationService;
        this.mapper = mapper;
    }

    public List<GeofenceResponse> listGeofences(UUID userId) {
        var pairOpt = authorizationService.findActivePair(userId);
        List<GeofenceEntity> fences = pairOpt.isPresent()
                ? geofenceRepository.findByUserIdInAndActiveTrueOrderByCreatedAtDesc(
                List.of(userId, pairOpt.get().partnerOf(userId)))
                : geofenceRepository.findByUserIdAndActiveTrueOrderByCreatedAtDesc(userId);
        return fences.stream()
                .map(mapper::toGeofenceResponse)
                .toList();
    }

    public GeofenceResponse createGeofence(UUID userId, CreateGeofenceRequest request) {
        GeofenceEntity entity = new GeofenceEntity();
        entity.setUserId(userId);
        entity.setLabel(request.label().trim());
        entity.setLatitude(request.latitude());
        entity.setLongitude(request.longitude());
        entity.setRadiusMeters(request.radiusMeters());
        entity.setNotifyOnEnter(request.notifyOnEnter() == null || request.notifyOnEnter());
        entity.setNotifyOnExit(request.notifyOnExit() == null || request.notifyOnExit());
        entity.setActive(true);
        return mapper.toGeofenceResponse(geofenceRepository.save(entity));
    }

    public void deleteGeofence(UUID userId, UUID geofenceId) {
        var pairOpt = authorizationService.findActivePair(userId);
        GeofenceEntity entity = (pairOpt.isPresent()
                ? geofenceRepository.findByIdAndUserIdIn(geofenceId, List.of(userId, pairOpt.get().partnerOf(userId)))
                : geofenceRepository.findByIdAndUserId(geofenceId, userId))
                .orElseThrow(() -> new ResourceNotFoundException("GEOFENCE_NOT_FOUND", "Geofence not found"));
        geofenceRepository.delete(entity);
    }

    public void recordEvent(UUID userId, UUID geofenceId, GeofenceEventRequest request) {
        var pairOpt = authorizationService.findActivePair(userId);
        GeofenceEntity geofence = (pairOpt.isPresent()
                ? geofenceRepository.findByIdAndUserIdIn(geofenceId, List.of(userId, pairOpt.get().partnerOf(userId)))
                : geofenceRepository.findByIdAndUserId(geofenceId, userId))
                .orElseThrow(() -> new ResourceNotFoundException("GEOFENCE_NOT_FOUND", "Geofence not found"));

        boolean shouldNotify = ("ENTER".equals(request.transition()) && geofence.isNotifyOnEnter())
                || ("EXIT".equals(request.transition()) && geofence.isNotifyOnExit());
        if (!shouldNotify) {
            return;
        }

        DevicePermissionEntity perm = authorizationService.getLatestPermissions(userId).orElse(null);
        if (perm == null || !perm.isLocationSharingEnabled() || !perm.isGeofenceAlertsEnabled()) {
            return;
        }

        UserEntity actor = userService.requireActiveUser(userId);
        String title = formatGeofenceAlertTitle(actor.getDisplayName(), geofence.getLabel(), request.transition());

        authorizationService.findActivePair(userId).ifPresent(pair ->
                notificationService.createNotification(
                        pair.partnerOf(userId),
                        userId,
                        pair.getId(),
                        "GEOFENCE_" + request.transition(),
                        "geofenceAlerts",
                        title,
                        "Cảnh báo vùng an toàn (" + Math.round(geofence.getRadiusMeters()) + "m).",
                        Map.of(
                                "geofenceId", geofence.getId().toString(),
                                "label", geofence.getLabel(),
                                "transition", request.transition()
                        )
                )
        );
    }

    public void evaluateTransitionsForLocation(
            UUID actorUserId,
            double latitude,
            double longitude,
            Instant recordedAt
    ) {
        var pairOpt = authorizationService.findActivePair(actorUserId);
        if (pairOpt.isEmpty()) {
            return;
        }
        DevicePermissionEntity perm = authorizationService.getLatestPermissions(actorUserId).orElse(null);
        if (perm == null || !perm.isLocationSharingEnabled() || !perm.isGeofenceAlertsEnabled()) {
            return;
        }

        var pair = pairOpt.get();
        UUID partnerId = pair.partnerOf(actorUserId);
        List<GeofenceEntity> fences = geofenceRepository.findByUserIdInAndActiveTrueOrderByCreatedAtDesc(
                List.of(actorUserId, partnerId));
        if (fences.isEmpty()) {
            return;
        }

        String actorKey = actorUserId.toString();
        Instant now = recordedAt != null ? recordedAt : Instant.now();
        UserEntity actor = null;

        for (GeofenceEntity fence : fences) {
            double distanceMeters = HaversineUtil.distanceMeters(
                    latitude,
                    longitude,
                    fence.getLatitude(),
                    fence.getLongitude()
            );
            double enterRadius = fence.getRadiusMeters();
            double exitRadius = enterRadius + Math.max(35.0, enterRadius * 0.25);

            Boolean wasInside = fence.getMemberInside().get(actorKey);
            if (wasInside == null) {
                boolean initialInside = distanceMeters <= enterRadius;
                fence.getMemberInside().put(actorKey, initialInside);
                geofenceRepository.save(fence);
                continue;
            }

            String transition = null;
            if (!wasInside && distanceMeters <= enterRadius) {
                transition = "ENTER";
            } else if (wasInside && distanceMeters >= exitRadius) {
                transition = "EXIT";
            }
            if (transition == null) {
                continue;
            }

            Instant lastAt = fence.getLastTransitionAt().get(actorKey);
            if (lastAt != null && now.isBefore(lastAt.plusSeconds(TRANSITION_COOLDOWN_SECONDS))) {
                continue;
            }

            boolean nextInside = "ENTER".equals(transition);
            fence.getMemberInside().put(actorKey, nextInside);
            fence.getLastTransitionAt().put(actorKey, now);
            geofenceRepository.save(fence);

            boolean shouldNotify = (nextInside && fence.isNotifyOnEnter())
                    || (!nextInside && fence.isNotifyOnExit());
            if (!shouldNotify) {
                continue;
            }

            if (actor == null) {
                actor = userService.requireActiveUser(actorUserId);
            }
            String title = formatGeofenceAlertTitle(actor.getDisplayName(), fence.getLabel(), transition);
            notificationService.createNotification(
                    partnerId,
                    actorUserId,
                    pair.getId(),
                    "GEOFENCE_" + transition,
                    "geofenceAlerts",
                    title,
                    "Tự động phát hiện khi vào/ra vùng \"" + fence.getLabel() + "\" ("
                            + Math.round(fence.getRadiusMeters()) + "m).",
                    Map.of(
                            "geofenceId", fence.getId().toString(),
                            "label", fence.getLabel(),
                            "transition", transition
                    )
            );
        }
    }

    static String formatGeofenceAlertTitle(String actorName, String label, String transition) {
        String lower = label != null ? label.toLowerCase(Locale.ROOT) : "";
        boolean isHome = lower.contains("nhà") || lower.contains("home");
        boolean isSchoolOrWork = lower.contains("trường")
                || lower.contains("công ty")
                || lower.contains("cơ quan")
                || lower.contains("school")
                || lower.contains("office");

        if ("ENTER".equals(transition)) {
            if (isHome) {
                return actorName + " đã về tới \"" + label + "\" \uD83C\uDFE0";
            }
            if (isSchoolOrWork) {
                return actorName + " đã tới \"" + label + "\" \uD83C\uDFEB";
            }
            return actorName + " đã đến \"" + label + "\" \uD83D\uDCCD";
        }
        if (isHome) {
            return actorName + " đã rời khỏi \"" + label + "\" \uD83D\uDEB6";
        }
        return actorName + " đã rời khỏi \"" + label + "\"";
    }
}
