package com.coupleconnect.repository;

import com.coupleconnect.entity.ScreenTimeRecordEntity;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;

public interface ScreenTimeRecordRepository extends MongoRepository<ScreenTimeRecordEntity, UUID> {
    Optional<ScreenTimeRecordEntity> findByUserIdAndDeviceIdAndLocalDate(UUID userId, UUID deviceId, LocalDate localDate);

    @Query(value = "{ 'userId': ?0, 'localDate': { '$gte': ?1, '$lte': ?2 } }", sort = "{ 'localDate': 1 }")
    List<ScreenTimeRecordEntity> findByUserIdAndLocalDateBetweenOrderByLocalDateAsc(
            UUID userId, LocalDate from, LocalDate to);

    long deleteByUserId(UUID userId);
    long deleteByLocalDateBefore(LocalDate cutoff);
}
