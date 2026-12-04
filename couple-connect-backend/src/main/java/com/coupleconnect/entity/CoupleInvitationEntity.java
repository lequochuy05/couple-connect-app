package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import com.coupleconnect.common.InvitationStatus;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "couple_invitations")
@CompoundIndexes({
        @CompoundIndex(name = "idx_inv_inviter_status", def = "{'inviterId': 1, 'status': 1}"),
        @CompoundIndex(name = "idx_inv_target_status", def = "{'targetEmail': 1, 'status': 1}")
})
public class CoupleInvitationEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    private UUID inviterId;

    @Indexed(unique = true)
    private String inviteCode;

    private String targetEmail;

    private UUID acceptedBy;

    private InvitationStatus status = InvitationStatus.PENDING;

    private Instant expiresAt;

    private Instant respondedAt;

    public UUID getId() {
        return id;
    }

    public UUID getInviterId() {
        return inviterId;
    }

    public void setInviterId(UUID inviterId) {
        this.inviterId = inviterId;
    }

    public String getInviteCode() {
        return inviteCode;
    }

    public void setInviteCode(String inviteCode) {
        this.inviteCode = inviteCode;
    }

    public String getTargetEmail() {
        return targetEmail;
    }

    public void setTargetEmail(String targetEmail) {
        this.targetEmail = targetEmail;
    }

    public UUID getAcceptedBy() {
        return acceptedBy;
    }

    public void setAcceptedBy(UUID acceptedBy) {
        this.acceptedBy = acceptedBy;
    }

    public InvitationStatus getStatus() {
        return status;
    }

    public void setStatus(InvitationStatus status) {
        this.status = status;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public void setExpiresAt(Instant expiresAt) {
        this.expiresAt = expiresAt;
    }

    public Instant getRespondedAt() {
        return respondedAt;
    }

    public void setRespondedAt(Instant respondedAt) {
        this.respondedAt = respondedAt;
    }
}
