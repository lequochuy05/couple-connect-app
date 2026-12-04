package com.coupleconnect.repository;

import com.coupleconnect.common.InvitationStatus;
import com.coupleconnect.entity.CoupleInvitationEntity;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface CoupleInvitationRepository extends MongoRepository<CoupleInvitationEntity, UUID> {
    Optional<CoupleInvitationEntity> findByInviteCode(String inviteCode);
    List<CoupleInvitationEntity> findByInviterIdAndStatus(UUID inviterId, InvitationStatus status);
    List<CoupleInvitationEntity> findByTargetEmailIgnoreCaseAndStatus(String targetEmail, InvitationStatus status);
    long deleteByInviterId(UUID inviterId);
    long deleteByExpiresAtBefore(Instant cutoff);
}
