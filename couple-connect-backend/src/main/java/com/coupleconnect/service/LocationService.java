package com.coupleconnect.service;

import com.coupleconnect.common.HaversineUtil;
import com.coupleconnect.common.TelemetryStatus;
import com.coupleconnect.common.TimezoneUtil;
import com.coupleconnect.dto.request.LocationBatchRequest;
import com.coupleconnect.dto.request.LocationSampleInput;
import com.coupleconnect.dto.response.BatchSyncAckResponse;
import com.coupleconnect.dto.response.LatestLocationsResponse;
import com.coupleconnect.dto.response.LocationHistoryResponse;
import com.coupleconnect.dto.response.LocationPointResponse;
import com.coupleconnect.dto.response.PartnerBatteryStatusResponse;
import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.LocationRecordEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.exception.ForbiddenOperationException;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.LocationRecordRepository;
import com.coupleconnect.websocket.RealtimeLocationSocketHandler;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class LocationService {

    private final LocationRecordRepository locationRecordRepository;
    private final DeviceService deviceService;
    private final UserService userService;
    private final CoupleAuthorizationService authorizationService;
    private final GeofenceService geofenceService;
    private final DomainDtoMapper mapper;
    private final RealtimeLocationSocketHandler realtimeLocationSocketHandler;
    private final Clock clock;

    public LocationService(
            LocationRecordRepository locationRecordRepository,
            DeviceService deviceService,
            UserService userService,
            CoupleAuthorizationService authorizationService,
            GeofenceService geofenceService,
            DomainDtoMapper mapper,
            RealtimeLocationSocketHandler realtimeLocationSocketHandler,
            Clock clock
    ) {
        this.locationRecordRepository = locationRecordRepository;
        this.deviceService = deviceService;
        this.userService = userService;
        this.authorizationService = authorizationService;
        this.geofenceService = geofenceService;
        this.mapper = mapper;
        this.realtimeLocationSocketHandler = realtimeLocationSocketHandler;
        this.clock = clock;
    }

    public BatchSyncAckResponse ingestBatch(UUID userId, LocationBatchRequest request) {
        int deduplicated = 0;
        UUID lastDeviceId = null;
        LocationRecordEntity latestAccepted = null;

        List<UUID> candidateIds = request.records().stream()
                .map(LocationSampleInput::clientRecordId)
                .distinct()
                .toList();
        Set<UUID> existingIds = new HashSet<>();
        if (!candidateIds.isEmpty()) {
            for (LocationRecordEntity existing : locationRecordRepository.findByUserIdAndClientRecordIdIn(userId, candidateIds)) {
                existingIds.add(existing.getClientRecordId());
            }
        }

        List<LocationRecordEntity> toInsert = new ArrayList<>();
        for (LocationSampleInput sample : request.records()) {
            lastDeviceId = sample.deviceId();
            if (!existingIds.add(sample.clientRecordId())) {
                deduplicated++;
                continue;
            }
            LocationRecordEntity entity = new LocationRecordEntity();
            entity.setUserId(userId);
            entity.setDeviceId(sample.deviceId());
            entity.setClientRecordId(sample.clientRecordId());
            entity.setLatitude(sample.latitude());
            entity.setLongitude(sample.longitude());
            entity.setAccuracyMeters(sample.accuracyMeters());
            entity.setAltitudeMeters(sample.altitudeMeters());
            entity.setSpeedMps(sample.speedMps());
            entity.setBatteryPercent(sample.batteryPercent());
            entity.setBatteryCharging(sample.batteryCharging());
            entity.setSource(sample.source());
            entity.setRecordedAt(sample.recordedAt());
            toInsert.add(entity);

            if (latestAccepted == null || entity.getRecordedAt().isAfter(latestAccepted.getRecordedAt())) {
                latestAccepted = entity;
            }
        }

        if (!toInsert.isEmpty()) {
            locationRecordRepository.saveAll(toInsert);
        }
        int accepted = toInsert.size();

        if (lastDeviceId != null) {
            if (latestAccepted != null && latestAccepted.getBatteryPercent() != null) {
                deviceService.updateBatteryOnDevice(
                        userId,
                        lastDeviceId,
                        latestAccepted.getBatteryPercent(),
                        latestAccepted.getBatteryCharging()
                );
            } else {
                deviceService.touchLastSync(userId, lastDeviceId);
            }
        }

        if (latestAccepted != null) {
            final LocationRecordEntity pushed = latestAccepted;
            authorizationService.findActivePair(userId).ifPresent(pair -> {
                if (authorizationService.canReadPartnerLocation(userId)) {
                    realtimeLocationSocketHandler.pushPartnerLocation(
                            pair.partnerOf(userId),
                            mapper.toLocationPoint(pushed)
                    );
                }
            });
            geofenceService.evaluateTransitionsForLocation(
                    userId,
                    pushed.getLatitude(),
                    pushed.getLongitude(),
                    pushed.getRecordedAt()
            );
        }

        return new BatchSyncAckResponse(accepted, deduplicated, clock.instant());
    }

    public LatestLocationsResponse getLatestLocations(UUID userId) {
        return getLatestLocations(userId, authorizationService.findActivePair(userId));
    }

    public LatestLocationsResponse getLatestLocations(UUID userId, Optional<CouplePairEntity> activePairOpt) {
        LocationPointResponse selfPoint = locationRecordRepository.findFirstByUserIdOrderByRecordedAtDesc(userId)
                .map(mapper::toLocationPoint)
                .orElse(null);
        TelemetryStatus selfStatus = selfPoint != null ? TelemetryStatus.AVAILABLE : TelemetryStatus.NO_RECORDED_USAGE;

        if (activePairOpt.isEmpty()) {
            return new LatestLocationsResponse(selfStatus, selfPoint, TelemetryStatus.SHARING_DISABLED, null, null, null);
        }

        UUID partnerId = activePairOpt.get().partnerOf(userId);
        PartnerBatteryStatusResponse partnerBattery = deviceService.getLatestBatteryForUser(partnerId);

        if (!authorizationService.canReadPartnerLocation(partnerId)) {
            return new LatestLocationsResponse(selfStatus, selfPoint, TelemetryStatus.SHARING_DISABLED, null, null, partnerBattery);
        }

        LocationRecordEntity latestPartnerRecord = locationRecordRepository.findFirstByUserIdOrderByRecordedAtDesc(partnerId)
                .orElse(null);
        LocationPointResponse partnerPoint = latestPartnerRecord != null
                ? mapper.toLocationPoint(latestPartnerRecord)
                : null;

        if (partnerBattery == null && latestPartnerRecord != null && latestPartnerRecord.getBatteryPercent() != null) {
            partnerBattery = new PartnerBatteryStatusResponse(
                    latestPartnerRecord.getBatteryPercent().intValue(),
                    latestPartnerRecord.getBatteryCharging(),
                    latestPartnerRecord.getRecordedAt()
            );
        }

        if (partnerPoint == null) {
            return new LatestLocationsResponse(selfStatus, selfPoint, TelemetryStatus.NO_RECORDED_USAGE, null, null, partnerBattery);
        }

        Double distance = selfPoint != null
                ? HaversineUtil.distanceMeters(
                selfPoint.latitude(), selfPoint.longitude(),
                partnerPoint.latitude(), partnerPoint.longitude())
                : null;

        return new LatestLocationsResponse(selfStatus, selfPoint, TelemetryStatus.AVAILABLE, partnerPoint, distance, partnerBattery);
    }

    public LocationHistoryResponse getHistory(UUID userId, String target, LocalDate date) {
        String normalizedTarget = (target == null || target.isBlank()) ? "PARTNER" : target.trim().toUpperCase();
        UUID targetUserId;

        if ("SELF".equals(normalizedTarget)) {
            targetUserId = userId;
        } else {
            CouplePairEntity pair = authorizationService.requireActivePair(userId);
            UUID partnerId = pair.partnerOf(userId);
            if (!authorizationService.canReadPartnerLocation(partnerId)) {
                throw new ForbiddenOperationException("SHARING_DISABLED", "Partner has disabled location sharing");
            }
            targetUserId = partnerId;
            normalizedTarget = "PARTNER";
        }

        UserEntity targetUser = userService.requireActiveUser(targetUserId);
        Instant from = TimezoneUtil.startOfLocalDateUtc(date, targetUser.getTimezone());
        Instant to = TimezoneUtil.endOfLocalDateUtc(date, targetUser.getTimezone()).minusMillis(1);

        List<LocationPointResponse> points = locationRecordRepository
                .findByUserIdAndRecordedAtBetweenOrderByRecordedAtAsc(targetUserId, from, to)
                .stream()
                .map(mapper::toLocationPoint)
                .toList();

        return new LocationHistoryResponse(date, normalizedTarget, points);
    }
}
