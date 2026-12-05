package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "geofences")
@CompoundIndex(name = "idx_geo_user_active", def = "{'userId': 1, 'active': 1}")
public class GeofenceEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    private UUID userId;

    private String label;

    private double latitude;

    private double longitude;

    private double radiusMeters;

    private boolean notifyOnEnter = true;

    private boolean notifyOnExit = true;

    private boolean active = true;

    private Map<String, Boolean> memberInside = new HashMap<>();

    private Map<String, Instant> lastTransitionAt = new HashMap<>();

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public double getLatitude() {
        return latitude;
    }

    public void setLatitude(double latitude) {
        this.latitude = latitude;
    }

    public double getLongitude() {
        return longitude;
    }

    public void setLongitude(double longitude) {
        this.longitude = longitude;
    }

    public double getRadiusMeters() {
        return radiusMeters;
    }

    public void setRadiusMeters(double radiusMeters) {
        this.radiusMeters = radiusMeters;
    }

    public boolean isNotifyOnEnter() {
        return notifyOnEnter;
    }

    public void setNotifyOnEnter(boolean notifyOnEnter) {
        this.notifyOnEnter = notifyOnEnter;
    }

    public boolean isNotifyOnExit() {
        return notifyOnExit;
    }

    public void setNotifyOnExit(boolean notifyOnExit) {
        this.notifyOnExit = notifyOnExit;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Map<String, Boolean> getMemberInside() {
        if (memberInside == null) {
            memberInside = new HashMap<>();
        }
        return memberInside;
    }

    public void setMemberInside(Map<String, Boolean> memberInside) {
        this.memberInside = memberInside != null ? memberInside : new HashMap<>();
    }

    public Map<String, Instant> getLastTransitionAt() {
        if (lastTransitionAt == null) {
            lastTransitionAt = new HashMap<>();
        }
        return lastTransitionAt;
    }

    public void setLastTransitionAt(Map<String, Instant> lastTransitionAt) {
        this.lastTransitionAt = lastTransitionAt != null ? lastTransitionAt : new HashMap<>();
    }
}
