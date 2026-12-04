package com.coupleconnect.repository;

import com.coupleconnect.entity.RefreshTokenEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface RefreshTokenRepository extends MongoRepository<RefreshTokenEntity, UUID> {
    Optional<RefreshTokenEntity> findByTokenHash(String tokenHash);
    List<RefreshTokenEntity> findByTokenFamilyIdAndRevokedAtIsNull(UUID tokenFamilyId);
    List<RefreshTokenEntity> findByUserIdAndRevokedAtIsNull(UUID userId);
    long deleteByUserId(UUID userId);
    long deleteByExpiresAtBefore(Instant cutoff);
}
