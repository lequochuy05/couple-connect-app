package com.coupleconnect.service;

import com.coupleconnect.common.NotificationDeliveryStatus;
import com.coupleconnect.dto.response.NotificationResponse;
import com.coupleconnect.entity.DeviceEntity;
import com.coupleconnect.repository.DeviceRepository;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.Message;
import com.google.firebase.messaging.MessagingErrorCode;
import jakarta.annotation.PostConstruct;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class FcmPushService {

    private static final Logger log = LoggerFactory.getLogger(FcmPushService.class);
    private static final String FIREBASE_APP_NAME = "couple-connect-fcm";

    private final DeviceRepository deviceRepository;
    private final boolean fcmEnabled;
    private final String credentialsJson;

    private volatile FirebaseMessaging firebaseMessaging;

    public FcmPushService(
            DeviceRepository deviceRepository,
            @Value("${app.fcm.enabled:false}") boolean fcmEnabled,
            @Value("${app.fcm.credentials-json:}") String credentialsJson
    ) {
        this.deviceRepository = deviceRepository;
        this.fcmEnabled = fcmEnabled;
        this.credentialsJson = credentialsJson != null ? credentialsJson.trim() : "";
    }

    @PostConstruct
    void init() {
        if (!fcmEnabled) {
            log.info("FCM push disabled (app.fcm.enabled=false)");
            return;
        }
        if (credentialsJson.isBlank()) {
            log.warn("FCM push enabled but FIREBASE_CREDENTIALS_JSON is empty; pushes will be skipped");
            return;
        }

        try {
            FirebaseApp existing = findExistingApp();
            if (existing != null) {
                this.firebaseMessaging = FirebaseMessaging.getInstance(existing);
                return;
            }

            try (InputStream stream = openCredentialsStream(credentialsJson)) {
                GoogleCredentials credentials = GoogleCredentials.fromStream(stream);
                FirebaseOptions options = FirebaseOptions.builder()
                        .setCredentials(credentials)
                        .build();
                FirebaseApp app = FirebaseApp.initializeApp(options, FIREBASE_APP_NAME);
                this.firebaseMessaging = FirebaseMessaging.getInstance(app);
                log.info("Firebase Admin Messaging initialized cleanly");
            }
        } catch (Exception ex) {
            log.error("Failed to initialize Firebase Admin Messaging; FCM pushes disabled", ex);
            this.firebaseMessaging = null;
        }
    }

    public boolean isReady() {
        return fcmEnabled && firebaseMessaging != null;
    }

    public NotificationDeliveryStatus dispatchNotification(
            UUID recipientUserId,
            NotificationResponse notification
    ) {
        FirebaseMessaging messaging = this.firebaseMessaging;
        if (!fcmEnabled || messaging == null || recipientUserId == null || notification == null) {
            return NotificationDeliveryStatus.SKIPPED;
        }

        List<DeviceEntity> devices = deviceRepository.findByUserIdAndActiveTrueOrderByLastSyncAtDesc(recipientUserId);
        Set<String> tokens = new LinkedHashSet<>();
        for (DeviceEntity device : devices) {
            if (device.getFcmToken() != null && !device.getFcmToken().isBlank()) {
                tokens.add(device.getFcmToken().trim());
            }
        }
        if (tokens.isEmpty()) {
            return NotificationDeliveryStatus.SKIPPED;
        }

        int successCount = 0;
        Set<String> invalidTokens = new LinkedHashSet<>();

        for (String token : tokens) {
            Message message = Message.builder()
                    .setToken(token)
                    .setAndroidConfig(AndroidConfig.builder()
                            .setPriority(AndroidConfig.Priority.HIGH)
                            .setTtl(TimeUnit.MINUTES.toMillis(15))
                            .build())
                    .putData("notificationId", notification.id().toString())
                    .putData("type", notification.type())
                    .putData("title", notification.title())
                    .putData("body", notification.body())
                    .putData("createdAt", notification.createdAt().toString())
                    .build();

            try {
                messaging.send(message);
                successCount++;
            } catch (FirebaseMessagingException ex) {
                MessagingErrorCode errCode = ex.getMessagingErrorCode();
                log.warn("FCM delivery failed tokenPrefix={} errorCode={}",
                        token.substring(0, Math.min(12, token.length())), errCode);
                if (errCode == MessagingErrorCode.UNREGISTERED || errCode == MessagingErrorCode.SENDER_ID_MISMATCH) {
                    invalidTokens.add(token);
                }
            }
        }

        if (!invalidTokens.isEmpty()) {
            for (DeviceEntity device : devices) {
                if (device.getFcmToken() != null && invalidTokens.contains(device.getFcmToken().trim())) {
                    device.setFcmToken(null);
                    deviceRepository.save(device);
                }
            }
        }

        return successCount > 0 ? NotificationDeliveryStatus.SENT : NotificationDeliveryStatus.FAILED;
    }

    public NotificationDeliveryStatus dispatchSilentSyncWakeup(
            UUID recipientUserId,
            String reason
    ) {
        FirebaseMessaging messaging = this.firebaseMessaging;
        if (!fcmEnabled || messaging == null || recipientUserId == null) {
            return NotificationDeliveryStatus.SKIPPED;
        }

        List<DeviceEntity> devices = deviceRepository.findByUserIdAndActiveTrueOrderByLastSyncAtDesc(recipientUserId);
        Set<String> tokens = new LinkedHashSet<>();
        for (DeviceEntity device : devices) {
            if (device.getFcmToken() != null && !device.getFcmToken().isBlank()) {
                tokens.add(device.getFcmToken().trim());
            }
        }
        if (tokens.isEmpty()) {
            return NotificationDeliveryStatus.SKIPPED;
        }

        String safeReason = (reason != null && !reason.isBlank()) ? reason.trim() : "partner_refresh";
        String requestedAt = Instant.now().toString();
        int successCount = 0;
        Set<String> invalidTokens = new LinkedHashSet<>();

        for (String token : tokens) {
            Message message = Message.builder()
                    .setToken(token)
                    .setAndroidConfig(AndroidConfig.builder()
                            .setPriority(AndroidConfig.Priority.HIGH)
                            .setTtl(TimeUnit.MINUTES.toMillis(5))
                            .build())
                    .putData("type", "SYNC_TELEMETRY_NOW")
                    .putData("reason", safeReason)
                    .putData("requestedAt", requestedAt)
                    .build();

            try {
                messaging.send(message);
                successCount++;
            } catch (FirebaseMessagingException ex) {
                MessagingErrorCode errCode = ex.getMessagingErrorCode();
                log.warn("FCM silent sync wakeup failed tokenPrefix={} errorCode={}",
                        token.substring(0, Math.min(12, token.length())), errCode);
                if (errCode == MessagingErrorCode.UNREGISTERED || errCode == MessagingErrorCode.SENDER_ID_MISMATCH) {
                    invalidTokens.add(token);
                }
            }
        }

        if (!invalidTokens.isEmpty()) {
            for (DeviceEntity device : devices) {
                if (device.getFcmToken() != null && invalidTokens.contains(device.getFcmToken().trim())) {
                    device.setFcmToken(null);
                    deviceRepository.save(device);
                }
            }
        }

        return successCount > 0 ? NotificationDeliveryStatus.SENT : NotificationDeliveryStatus.FAILED;
    }

    private FirebaseApp findExistingApp() {
        for (FirebaseApp app : FirebaseApp.getApps()) {
            if (FIREBASE_APP_NAME.equals(app.getName())) {
                return app;
            }
        }
        return null;
    }

    static InputStream openCredentialsStream(String rawOrPath) throws IOException {
        String trimmed = rawOrPath.trim();
        if (trimmed.startsWith("{")) {
            return new ByteArrayInputStream(trimmed.getBytes(StandardCharsets.UTF_8));
        }
        Path filePath = Path.of(trimmed);
        if (Files.isRegularFile(filePath)) {
            return Files.newInputStream(filePath);
        }
        byte[] decoded = Base64.getDecoder().decode(trimmed);
        return new ByteArrayInputStream(decoded);
    }
}
