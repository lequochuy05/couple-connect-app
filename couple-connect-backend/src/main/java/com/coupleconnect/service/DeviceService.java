package com.coupleconnect.service;

import com.coupleconnect.dto.request.DeviceRegisterRequest;
import com.coupleconnect.dto.request.UpdateDeviceTelemetryRequest;
import com.coupleconnect.dto.request.UpdateFcmTokenRequest;
import com.coupleconnect.dto.response.DeviceResponse;
import com.coupleconnect.dto.response.PartnerBatteryStatusResponse;
import com.coupleconnect.entity.DeviceEntity;
import com.coupleconnect.entity.DevicePermissionEntity;
import com.coupleconnect.exception.ResourceNotFoundException;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.DevicePermissionRepository;
import com.coupleconnect.repository.DeviceRepository;
import com.coupleconnect.websocket.RealtimeLocationSocketHandler;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class DeviceService {

    private final DeviceRepository deviceRepository;
    private final DevicePermissionRepository devicePermissionRepository;
    private final CoupleAuthorizationService authorizationService;
    private final RealtimeLocationSocketHandler realtimeLocationSocketHandler;
    private final DomainDtoMapper mapper;
    private final Clock clock;

    public DeviceService(
            DeviceRepository deviceRepository,
            DevicePermissionRepository devicePermissionRepository,
            CoupleAuthorizationService authorizationService,
            RealtimeLocationSocketHandler realtimeLocationSocketHandler,
            DomainDtoMapper mapper,
            Clock clock
    ) {
        this.deviceRepository = deviceRepository;
        this.devicePermissionRepository = devicePermissionRepository;
        this.authorizationService = authorizationService;
        this.realtimeLocationSocketHandler = realtimeLocationSocketHandler;
        this.mapper = mapper;
        this.clock = clock;
    }

    public DeviceResponse registerDevice(UUID userId, DeviceRegisterRequest request) {
        DeviceEntity device = deviceRepository.findByInstallationId(request.installationId().trim())
                .orElseGet(DeviceEntity::new);

        device.setUserId(userId);
        device.setInstallationId(request.installationId().trim());
        device.setDeviceName(request.deviceName());
        device.setManufacturer(request.manufacturer());
        device.setModel(request.model());
        device.setAndroidSdk(request.androidSdk());
        device.setAppVersion(request.appVersion());
        if (request.fcmToken() != null && !request.fcmToken().isBlank()) {
            device.setFcmToken(request.fcmToken().trim());
        }
        device.setActive(true);
        device.setLastSyncAt(clock.instant());
        device = deviceRepository.save(device);

        UUID savedDeviceId = device.getId();
        devicePermissionRepository.findByDeviceId(savedDeviceId).orElseGet(() -> {
            DevicePermissionEntity perm = new DevicePermissionEntity();
            perm.setUserId(userId);
            perm.setDeviceId(savedDeviceId);
            return devicePermissionRepository.save(perm);
        });

        return mapper.toDeviceResponse(device);
    }

    public void touchLastSync(UUID userId, UUID deviceId) {
        DeviceEntity device = deviceRepository.findByIdAndUserId(deviceId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("DEVICE_NOT_FOUND", "Registered device not found"));
        device.setLastSyncAt(clock.instant());
        deviceRepository.save(device);
    }

    public void updateBatteryOnDevice(
            UUID userId,
            UUID deviceId,
            Short batteryPercent,
            Boolean batteryCharging
    ) {
        DeviceEntity device = deviceRepository.findByIdAndUserId(deviceId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("DEVICE_NOT_FOUND", "Registered device not found"));
        Instant now = clock.instant();
        device.setLastSyncAt(now);
        boolean batteryChanged = false;
        if (batteryPercent != null) {
            device.setBatteryPercent(batteryPercent.intValue());
            device.setBatteryCharging(batteryCharging);
            device.setBatteryUpdatedAt(now);
            batteryChanged = true;
        }
        device = deviceRepository.save(device);
        if (batteryChanged) {
            pushBatteryUpdateToPartner(userId, device);
        }
    }

    public PartnerBatteryStatusResponse updateTelemetry(UUID userId, UpdateDeviceTelemetryRequest request) {
        DeviceEntity device = deviceRepository.findByInstallationId(request.installationId().trim())
                .filter(d -> userId.equals(d.getUserId()))
                .orElseThrow(() -> new ResourceNotFoundException("DEVICE_NOT_FOUND", "Registered device not found"));

        Instant now = clock.instant();
        device.setLastSyncAt(now);
        if (request.batteryPercent() != null) {
            device.setBatteryPercent(request.batteryPercent());
            device.setBatteryCharging(request.batteryCharging());
            device.setBatteryUpdatedAt(now);
        } else if (request.batteryCharging() != null) {
            device.setBatteryCharging(request.batteryCharging());
            device.setBatteryUpdatedAt(now);
        }
        device = deviceRepository.save(device);
        PartnerBatteryStatusResponse response = toBatteryStatus(device);
        if (response != null) {
            pushBatteryUpdateToPartner(userId, device);
        }
        return response != null ? response : new PartnerBatteryStatusResponse(null, null, now);
    }

    public PartnerBatteryStatusResponse getLatestBatteryForUser(UUID userId) {
        return deviceRepository.findByUserIdAndActiveTrueOrderByLastSyncAtDesc(userId)
                .stream()
                .filter(d -> d.getBatteryPercent() != null)
                .findFirst()
                .map(DeviceService::toBatteryStatus)
                .orElse(null);
    }

    public DeviceResponse updateFcmToken(UUID userId, UpdateFcmTokenRequest request) {
        DeviceEntity device = deviceRepository.findByInstallationId(request.installationId().trim())
                .filter(d -> userId.equals(d.getUserId()))
                .orElseThrow(() -> new ResourceNotFoundException("DEVICE_NOT_FOUND", "Registered device not found"));
        String normalized = (request.fcmToken() != null && !request.fcmToken().isBlank())
                ? request.fcmToken().trim()
                : null;
        device.setFcmToken(normalized);
        device.setLastSyncAt(clock.instant());
        device = deviceRepository.save(device);
        return mapper.toDeviceResponse(device);
    }

    public void clearFcmToken(UUID userId, String installationId) {
        if (installationId == null || installationId.isBlank()) {
            return;
        }
        deviceRepository.findByInstallationId(installationId.trim())
                .filter(d -> userId.equals(d.getUserId()))
                .ifPresent(device -> {
                    device.setFcmToken(null);
                    deviceRepository.save(device);
                });
    }

    private void pushBatteryUpdateToPartner(UUID userId, DeviceEntity device) {
        PartnerBatteryStatusResponse status = toBatteryStatus(device);
        if (status == null) {
            return;
        }
        authorizationService.findActivePair(userId).ifPresent(pair ->
                realtimeLocationSocketHandler.pushPartnerBattery(pair.partnerOf(userId), status)
        );
    }

    private static PartnerBatteryStatusResponse toBatteryStatus(DeviceEntity device) {
        if (device.getBatteryPercent() == null) {
            return null;
        }
        return new PartnerBatteryStatusResponse(
                device.getBatteryPercent(),
                device.getBatteryCharging(),
                device.getBatteryUpdatedAt() != null ? device.getBatteryUpdatedAt() : device.getLastSyncAt()
        );
    }
}
