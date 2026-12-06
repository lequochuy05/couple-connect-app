package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import com.coupleconnect.common.NotificationDeliveryStatus;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "notifications")
@CompoundIndexes({
        @CompoundIndex(name = "idx_notif_recipient_created", def = "{'recipientUserId': 1, 'createdAt': -1}"),
        @CompoundIndex(name = "idx_notif_recipient_read", def = "{'recipientUserId': 1, 'read': 1}"),
        @CompoundIndex(name = "idx_notif_read_created", def = "{'read': 1, 'createdAt': 1}")
})
public class NotificationEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    private UUID recipientUserId;

    private UUID actorUserId;

    private UUID couplePairId;

    private String type;

    private String title;

    private String body;

    private Map<String, Object> metadata = new HashMap<>();

    private NotificationDeliveryStatus deliveryStatus = NotificationDeliveryStatus.PENDING;

    private boolean read;

    private Instant readAt;

    private Instant sentAt;

    public UUID getId() {
        return id;
    }

    public UUID getRecipientUserId() {
        return recipientUserId;
    }

    public void setRecipientUserId(UUID recipientUserId) {
        this.recipientUserId = recipientUserId;
    }

    public UUID getActorUserId() {
        return actorUserId;
    }

    public void setActorUserId(UUID actorUserId) {
        this.actorUserId = actorUserId;
    }

    public UUID getCouplePairId() {
        return couplePairId;
    }

    public void setCouplePairId(UUID couplePairId) {
        this.couplePairId = couplePairId;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getBody() {
        return body;
    }

    public void setBody(String body) {
        this.body = body;
    }

    public Map<String, Object> getMetadata() {
        return metadata;
    }

    public void setMetadata(Map<String, Object> metadata) {
        this.metadata = metadata;
    }

    public NotificationDeliveryStatus getDeliveryStatus() {
        return deliveryStatus;
    }

    public void setDeliveryStatus(NotificationDeliveryStatus deliveryStatus) {
        this.deliveryStatus = deliveryStatus;
    }

    public boolean isRead() {
        return read;
    }

    public void setRead(boolean read) {
        this.read = read;
    }

    public Instant getReadAt() {
        return readAt;
    }

    public void setReadAt(Instant readAt) {
        this.readAt = readAt;
    }

    public Instant getSentAt() {
        return sentAt;
    }

    public void setSentAt(Instant sentAt) {
        this.sentAt = sentAt;
    }
}
