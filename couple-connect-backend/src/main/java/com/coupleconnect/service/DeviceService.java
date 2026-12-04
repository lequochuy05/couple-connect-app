package com.coupleconnect.service;

import com.coupleconnect.dto.request.DeviceRegisterRequest;
import com.coupleconnect.dto.response.DeviceResponse;
import com.coupleconnect.entity.DeviceEntity;
import com.coupleconnect.entity.DevicePermissionEntity;
import com.coupleconnect.exception.ResourceNotFoundException;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.DevicePermissionRepository;
import com.coupleconnect.repository.DeviceRepository;
import java.time.Clock;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class DeviceService {

    private final DeviceRepository deviceRepository;
    private final DevicePermissionRepository devicePermissionRepository;
    private final DomainDtoMapper mapper;
    private final Clock clock;

    public DeviceService(
            DeviceRepository deviceRepository,
            DevicePermissionRepository devicePermissionRepository,
            DomainDtoMapper mapper,
            Clock clock
    ) {
        this.deviceRepository = deviceRepository;
        this.devicePermissionRepository = devicePermissionRepository;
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
        device.setFcmToken(request.fcmToken());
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
}
