package com.coupleconnect.repository;

import com.coupleconnect.entity.DevicePermissionEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface DevicePermissionRepository extends MongoRepository<DevicePermissionEntity, UUID> {
    Optional<DevicePermissionEntity> findByDeviceId(UUID deviceId);
    Optional<DevicePermissionEntity> findFirstByUserIdOrderByUpdatedAtDesc(UUID userId);
    long deleteByUserId(UUID userId);
}
