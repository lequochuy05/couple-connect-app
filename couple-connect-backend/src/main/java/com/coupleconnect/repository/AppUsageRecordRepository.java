package com.coupleconnect.repository;

import com.coupleconnect.entity.AppUsageRecordEntity;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface AppUsageRecordRepository extends MongoRepository<AppUsageRecordEntity, UUID> {
    Optional<AppUsageRecordEntity> findByUserIdAndDeviceIdAndLocalDateAndPackageName(
            UUID userId, UUID deviceId, LocalDate localDate, String packageName);
    List<AppUsageRecordEntity> findByUserIdAndDeviceIdAndLocalDate(
            UUID userId, UUID deviceId, LocalDate localDate);
    List<AppUsageRecordEntity> findByUserIdAndLocalDateOrderByForegroundMsDesc(UUID userId, LocalDate localDate);
    long deleteByUserId(UUID userId);
    long deleteByLocalDateBefore(LocalDate cutoff);
}
