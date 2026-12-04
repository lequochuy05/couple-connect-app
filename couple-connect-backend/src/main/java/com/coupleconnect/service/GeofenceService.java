package com.coupleconnect.service;

import com.coupleconnect.dto.request.CreateGeofenceRequest;
import com.coupleconnect.dto.request.GeofenceEventRequest;
import com.coupleconnect.dto.response.GeofenceResponse;
import com.coupleconnect.entity.DevicePermissionEntity;
import com.coupleconnect.entity.GeofenceEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.exception.ResourceNotFoundException;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.GeofenceRepository;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class GeofenceService {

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
        return geofenceRepository.findByUserIdAndActiveTrueOrderByCreatedAtDesc(userId).stream()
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
        GeofenceEntity entity = geofenceRepository.findByIdAndUserId(geofenceId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("GEOFENCE_NOT_FOUND", "Geofence not found"));
        geofenceRepository.delete(entity);
    }
    public void recordEvent(UUID userId, UUID geofenceId, GeofenceEventRequest request) {
        GeofenceEntity geofence = geofenceRepository.findByIdAndUserId(geofenceId, userId)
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
        String actionText = "ENTER".equals(request.transition()) ? "đã đến" : "đã rời khỏi";

        authorizationService.findActivePair(userId).ifPresent(pair ->
                notificationService.createNotification(
                        pair.partnerOf(userId),
                        userId,
                        pair.getId(),
                        "GEOFENCE_" + request.transition(),
                        "geofenceAlerts",
                        actor.getDisplayName() + " " + actionText + " \"" + geofence.getLabel() + "\"",
                        "Cảnh báo vùng Geofence (" + Math.round(geofence.getRadiusMeters()) + "m).",
                        Map.of(
                                "geofenceId", geofence.getId().toString(),
                                "label", geofence.getLabel(),
                                "transition", request.transition()
                        )
                )
        );
    }
}
