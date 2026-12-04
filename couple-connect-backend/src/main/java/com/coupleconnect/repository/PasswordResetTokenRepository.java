package com.coupleconnect.repository;

import com.coupleconnect.entity.PasswordResetTokenEntity;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface PasswordResetTokenRepository extends MongoRepository<PasswordResetTokenEntity, UUID> {
    Optional<PasswordResetTokenEntity> findByTokenHash(String tokenHash);
    long deleteByUserId(UUID userId);
    long deleteByExpiresAtBefore(Instant cutoff);
}
