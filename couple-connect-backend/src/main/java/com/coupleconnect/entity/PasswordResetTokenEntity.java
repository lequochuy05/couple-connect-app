package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "password_reset_tokens")
/**
 * Token store reserved for FR-005 (email-based password reset), which is deferred
 * for the personal 2-user release in favor of authenticated {@code PUT /api/v1/users/me/password}.
 * Cleanup and account-deletion cascades remain wired for forward compatibility.
 */
public class PasswordResetTokenEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    @Indexed
    private UUID userId;

    @Indexed(unique = true)
    private String tokenHash;

    @Indexed
    private Instant expiresAt;

    private Instant usedAt;

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public String getTokenHash() {
        return tokenHash;
    }

    public void setTokenHash(String tokenHash) {
        this.tokenHash = tokenHash;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public void setExpiresAt(Instant expiresAt) {
        this.expiresAt = expiresAt;
    }

    public Instant getUsedAt() {
        return usedAt;
    }

    public void setUsedAt(Instant usedAt) {
        this.usedAt = usedAt;
    }
}
