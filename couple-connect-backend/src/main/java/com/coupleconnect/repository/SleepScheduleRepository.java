package com.coupleconnect.repository;

import com.coupleconnect.entity.SleepScheduleEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface SleepScheduleRepository extends MongoRepository<SleepScheduleEntity, UUID> {
    Optional<SleepScheduleEntity> findByUserId(UUID userId);
    long deleteByUserId(UUID userId);
}
