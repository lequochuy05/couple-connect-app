package com.coupleconnect.service;

import com.coupleconnect.common.CoupleStatus;
import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.DevicePermissionEntity;
import com.coupleconnect.exception.ResourceNotFoundException;
import com.coupleconnect.repository.CouplePairRepository;
import com.coupleconnect.repository.DevicePermissionRepository;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class CoupleAuthorizationService {

    private final CouplePairRepository couplePairRepository;
    private final DevicePermissionRepository devicePermissionRepository;

    public CoupleAuthorizationService(
            CouplePairRepository couplePairRepository,
            DevicePermissionRepository devicePermissionRepository
    ) {
        this.couplePairRepository = couplePairRepository;
        this.devicePermissionRepository = devicePermissionRepository;
    }

    public Optional<CouplePairEntity> findActivePair(UUID userId) {
        return couplePairRepository.findByUserIdAndStatus(userId, CoupleStatus.ACTIVE);
    }

    public CouplePairEntity requireActivePair(UUID userId) {
        return findActivePair(userId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "COUPLE_INACTIVE",
                        "No active couple connection found for the current user"
                ));
    }

    public Optional<DevicePermissionEntity> getLatestPermissions(UUID userId) {
        return devicePermissionRepository.findFirstByUserIdOrderByUpdatedAtDesc(userId);
    }

    public boolean canReadPartnerLocation(UUID partnerUserId) {
        return getLatestPermissions(partnerUserId)
                .map(DevicePermissionEntity::isLocationSharingEnabled)
                .orElse(false);
    }

    public boolean canReadPartnerScreenTime(UUID partnerUserId) {
        return getLatestPermissions(partnerUserId)
                .map(DevicePermissionEntity::isScreenTimeSharingEnabled)
                .orElse(false);
    }

    public boolean isPartnerHidingNighttimeAppNames(UUID partnerUserId) {
        return getLatestPermissions(partnerUserId)
                .map(DevicePermissionEntity::isHideAppNamesInNighttime)
                .orElse(false);
    }
}
