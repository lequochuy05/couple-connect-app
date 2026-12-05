package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import com.coupleconnect.common.CoupleStatus;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "couple_pairs")
@CompoundIndexes({
        @CompoundIndex(name = "idx_pair_user_a_status", def = "{'userAId': 1, 'status': 1}"),
        @CompoundIndex(name = "idx_pair_user_b_status", def = "{'userBId': 1, 'status': 1}")
})
public class CouplePairEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    private UUID userAId;

    private UUID userBId;

    private List<UUID> activeUserIds;

    private UUID initiatedBy;

    private CoupleStatus status = CoupleStatus.ACTIVE;

    private Instant pairedAt;

    private LocalDate relationshipStartedAt;

    private Instant disconnectedAt;

    private UUID disconnectedBy;

    private void refreshActiveUserIds() {
        if (status == CoupleStatus.ACTIVE && userAId != null && userBId != null) {
            this.activeUserIds = List.of(userAId, userBId);
        } else {
            this.activeUserIds = null;
        }
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserAId() {
        return userAId;
    }

    public void setUserAId(UUID userAId) {
        this.userAId = userAId;
        refreshActiveUserIds();
    }

    public UUID getUserBId() {
        return userBId;
    }

    public void setUserBId(UUID userBId) {
        this.userBId = userBId;
        refreshActiveUserIds();
    }

    public List<UUID> getActiveUserIds() {
        return activeUserIds;
    }

    public UUID getInitiatedBy() {
        return initiatedBy;
    }

    public void setInitiatedBy(UUID initiatedBy) {
        this.initiatedBy = initiatedBy;
    }

    public CoupleStatus getStatus() {
        return status;
    }

    public void setStatus(CoupleStatus status) {
        this.status = status;
        refreshActiveUserIds();
    }

    public Instant getPairedAt() {
        return pairedAt;
    }

    public void setPairedAt(Instant pairedAt) {
        this.pairedAt = pairedAt;
    }

    public LocalDate getRelationshipStartedAt() {
        return relationshipStartedAt;
    }

    public void setRelationshipStartedAt(LocalDate relationshipStartedAt) {
        this.relationshipStartedAt = relationshipStartedAt;
    }

    public Instant getDisconnectedAt() {
        return disconnectedAt;
    }

    public void setDisconnectedAt(Instant disconnectedAt) {
        this.disconnectedAt = disconnectedAt;
    }

    public UUID getDisconnectedBy() {
        return disconnectedBy;
    }

    public void setDisconnectedBy(UUID disconnectedBy) {
        this.disconnectedBy = disconnectedBy;
    }

    public UUID partnerOf(UUID userId) {
        return userAId.equals(userId) ? userBId : userAId;
    }
}
