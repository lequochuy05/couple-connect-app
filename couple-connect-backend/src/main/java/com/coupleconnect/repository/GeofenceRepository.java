package com.coupleconnect.repository;

import com.coupleconnect.entity.GeofenceEntity;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface GeofenceRepository extends MongoRepository<GeofenceEntity, UUID> {
    List<GeofenceEntity> findByUserIdAndActiveTrueOrderByCreatedAtDesc(UUID userId);
    List<GeofenceEntity> findByUserIdInAndActiveTrueOrderByCreatedAtDesc(List<UUID> userIds);
    Optional<GeofenceEntity> findByIdAndUserId(UUID id, UUID userId);
    Optional<GeofenceEntity> findByIdAndUserIdIn(UUID id, List<UUID> userIds);
    long deleteByUserId(UUID userId);
}
