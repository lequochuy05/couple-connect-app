package com.coupleconnect.repository;

import com.coupleconnect.entity.DeviceEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface DeviceRepository extends MongoRepository<DeviceEntity, UUID> {
    Optional<DeviceEntity> findByInstallationId(String installationId);
    Optional<DeviceEntity> findByIdAndUserId(UUID id, UUID userId);
    Optional<DeviceEntity> findFirstByUserIdAndActiveTrueOrderByLastSyncAtDesc(UUID userId);
    List<DeviceEntity> findByUserIdAndActiveTrueOrderByLastSyncAtDesc(UUID userId);
    long deleteByUserId(UUID userId);
}
