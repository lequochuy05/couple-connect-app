package com.coupleconnect.entity;

import com.coupleconnect.common.AccountStatus;
import com.coupleconnect.common.BaseAuditableEntity;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "users")
public class UserEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    @Indexed(unique = true)
    private String email;

    private String passwordHash;

    private String displayName;

    private String avatarKey;

    private String timezone = "UTC";

    private AccountStatus accountStatus = AccountStatus.ACTIVE;

    private Map<String, Boolean> notificationPreferences = new HashMap<>(Map.of(
            "coupleEvents", true,
            "locationUpdates", true,
            "geofenceAlerts", true,
            "permissionChanges", true,
            "dailyReports", true,
            "bedtimeReminders", true,
            "syncErrors", true
    ));

    public UUID getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public String getDisplayName() {
        return displayName;
    }

    public void setDisplayName(String displayName) {
        this.displayName = displayName;
    }

    public String getAvatarKey() {
        return avatarKey;
    }

    public void setAvatarKey(String avatarKey) {
        this.avatarKey = avatarKey;
    }

    public String getTimezone() {
        return timezone;
    }

    public void setTimezone(String timezone) {
        this.timezone = timezone;
    }

    public AccountStatus getAccountStatus() {
        return accountStatus;
    }

    public void setAccountStatus(AccountStatus accountStatus) {
        this.accountStatus = accountStatus;
    }

    public Map<String, Boolean> getNotificationPreferences() {
        return notificationPreferences;
    }

    public void setNotificationPreferences(Map<String, Boolean> notificationPreferences) {
        this.notificationPreferences = notificationPreferences;
    }
}
