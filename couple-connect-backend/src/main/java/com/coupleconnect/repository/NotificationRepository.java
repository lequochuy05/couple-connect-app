package com.coupleconnect.repository;

import com.coupleconnect.entity.NotificationEntity;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface NotificationRepository extends MongoRepository<NotificationEntity, UUID> {
    Page<NotificationEntity> findByRecipientUserIdOrderByCreatedAtDesc(UUID recipientUserId, Pageable pageable);
    Optional<NotificationEntity> findByIdAndRecipientUserId(UUID id, UUID recipientUserId);
    long countByRecipientUserIdAndReadFalse(UUID recipientUserId);
    long deleteByRecipientUserId(UUID recipientUserId);
    long deleteByReadTrueAndCreatedAtBefore(Instant cutoff);
}
