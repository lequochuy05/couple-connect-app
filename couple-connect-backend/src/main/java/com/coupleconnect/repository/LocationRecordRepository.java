package com.coupleconnect.repository;

import com.coupleconnect.entity.LocationRecordEntity;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;

public interface LocationRecordRepository extends MongoRepository<LocationRecordEntity, UUID> {
    Optional<LocationRecordEntity> findFirstByUserIdOrderByRecordedAtDesc(UUID userId);

    @Query(value = "{ 'userId': ?0, 'recordedAt': { '$gte': ?1, '$lte': ?2 } }", sort = "{ 'recordedAt': 1 }")
    List<LocationRecordEntity> findByUserIdAndRecordedAtBetweenOrderByRecordedAtAsc(
            UUID userId, Instant from, Instant to);

    boolean existsByUserIdAndClientRecordId(UUID userId, UUID clientRecordId);
    List<LocationRecordEntity> findByUserIdAndClientRecordIdIn(UUID userId, Collection<UUID> clientRecordIds);
    long deleteByUserId(UUID userId);
    long deleteByRecordedAtBefore(Instant cutoff);
}
