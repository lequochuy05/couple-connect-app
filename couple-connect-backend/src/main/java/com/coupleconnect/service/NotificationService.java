package com.coupleconnect.service;

import com.coupleconnect.common.NotificationDeliveryStatus;
import com.coupleconnect.dto.request.NotificationPreferencesDto;
import com.coupleconnect.dto.response.NotificationPageResponse;
import com.coupleconnect.dto.response.NotificationResponse;
import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.NotificationEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.exception.ResourceNotFoundException;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.NotificationRepository;
import com.coupleconnect.repository.UserRepository;
import com.coupleconnect.websocket.RealtimeLocationSocketHandler;
import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final CoupleAuthorizationService authorizationService;
    private final RealtimeLocationSocketHandler realtimeLocationSocketHandler;
    private final DomainDtoMapper mapper;
    private final Clock clock;
    private final boolean fcmEnabled;

    public NotificationService(
            NotificationRepository notificationRepository,
            UserRepository userRepository,
            CoupleAuthorizationService authorizationService,
            RealtimeLocationSocketHandler realtimeLocationSocketHandler,
            DomainDtoMapper mapper,
            Clock clock,
            @Value("${app.fcm.enabled:false}") boolean fcmEnabled
    ) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.authorizationService = authorizationService;
        this.realtimeLocationSocketHandler = realtimeLocationSocketHandler;
        this.mapper = mapper;
        this.clock = clock;
        this.fcmEnabled = fcmEnabled;
    }
    public NotificationResponse createNotification(
            UUID recipientUserId,
            UUID actorUserId,
            UUID couplePairId,
            String type,
            String prefKey,
            String title,
            String body,
            Map<String, Object> metadata
    ) {
        UserEntity recipient = userRepository.findById(recipientUserId).orElse(null);
        if (recipient == null) {
            return null;
        }
        boolean allowed = recipient.getNotificationPreferences().getOrDefault(prefKey, true);
        if (!allowed) {
            return null;
        }

        NotificationEntity entity = new NotificationEntity();
        entity.setRecipientUserId(recipientUserId);
        entity.setActorUserId(actorUserId);
        entity.setCouplePairId(couplePairId);
        entity.setType(type);
        entity.setTitle(title);
        entity.setBody(body);
        entity.setMetadata(metadata != null ? new HashMap<>(metadata) : new HashMap<>());
        entity.setDeliveryStatus(fcmEnabled ? NotificationDeliveryStatus.SENT : NotificationDeliveryStatus.SKIPPED);
        if (fcmEnabled) {
            entity.setSentAt(clock.instant());
            log.debug("FCM dispatch queued for notification type={} recipient={}", type, recipientUserId);
        }
        entity = notificationRepository.save(entity);
        NotificationResponse response = mapper.toNotificationResponse(entity);
        realtimeLocationSocketHandler.pushPartnerNotification(recipientUserId, response);
        return response;
    }

    public NotificationResponse sendBedtimeNudge(UUID senderUserId, String customMessage) {
        CouplePairEntity pair = authorizationService.requireActivePair(senderUserId);
        UUID partnerId = pair.partnerOf(senderUserId);
        UserEntity sender = userRepository.findById(senderUserId)
                .orElseThrow(() -> new ResourceNotFoundException("USER_NOT_FOUND", "User not found"));

        String title = "Nhắc đi ngủ từ " + sender.getDisplayName() + " \uD83C\uDF19";
        String body = (customMessage != null && !customMessage.isBlank())
                ? customMessage.trim()
                : "Khuya rồi, tắt điện thoại nghỉ ngơi sớm nha! \uD83C\uDF19";

        NotificationResponse created = createNotification(
                partnerId,
                senderUserId,
                pair.getId(),
                "BEDTIME_REMINDER",
                "bedtimeReminders",
                title,
                body,
                Map.of("pairId", pair.getId().toString())
        );

        if (created == null) {
            return new NotificationResponse(UUID.randomUUID(), "BEDTIME_REMINDER", title, body, false, clock.instant());
        }
        return created;
    }

    public NotificationResponse sendWakeUpCall(UUID senderUserId, String customMessage) {
        CouplePairEntity pair = authorizationService.requireActivePair(senderUserId);
        UUID partnerId = pair.partnerOf(senderUserId);
        UserEntity sender = userRepository.findById(senderUserId)
                .orElseThrow(() -> new ResourceNotFoundException("USER_NOT_FOUND", "User not found"));

        String title = "Gọi dậy từ " + sender.getDisplayName() + " \u2600\uFE0F";
        String body = (customMessage != null && !customMessage.isBlank())
                ? customMessage.trim()
                : "Dậy thôi nào! Trễ giờ rồi đó \u2600\uFE0F";

        NotificationResponse created = createNotification(
                partnerId,
                senderUserId,
                pair.getId(),
                "WAKEUP_CALL",
                "bedtimeReminders",
                title,
                body,
                Map.of("pairId", pair.getId().toString())
        );

        if (created == null) {
            return new NotificationResponse(UUID.randomUUID(), "WAKEUP_CALL", title, body, false, clock.instant());
        }
        return created;
    }
    public NotificationPageResponse listNotifications(UUID userId, int page, int size) {
        int clampedSize = Math.min(Math.max(size, 1), 100);
        Page<NotificationEntity> result = notificationRepository.findByRecipientUserIdOrderByCreatedAtDesc(
                userId, PageRequest.of(Math.max(page, 0), clampedSize));
        List<NotificationResponse> items = result.getContent().stream()
                .map(mapper::toNotificationResponse)
                .toList();
        long unreadCount = notificationRepository.countByRecipientUserIdAndReadFalse(userId);
        return new NotificationPageResponse(items, result.getTotalElements(), unreadCount);
    }
    public void markAsRead(UUID userId, UUID notificationId) {
        NotificationEntity entity = notificationRepository.findByIdAndRecipientUserId(notificationId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("NOTIFICATION_NOT_FOUND", "Notification not found"));
        if (!entity.isRead()) {
            entity.setRead(true);
            entity.setReadAt(clock.instant());
            notificationRepository.save(entity);
        }
    }
    public NotificationPreferencesDto getPreferences(UUID userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("USER_NOT_FOUND", "User not found"));
        return mapper.toNotificationPreferences(user.getNotificationPreferences());
    }
    public NotificationPreferencesDto updatePreferences(UUID userId, NotificationPreferencesDto request) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("USER_NOT_FOUND", "User not found"));
        Map<String, Boolean> map = new HashMap<>();
        map.put("coupleEvents", request.coupleEvents());
        map.put("locationUpdates", request.locationUpdates());
        map.put("geofenceAlerts", request.geofenceAlerts());
        map.put("permissionChanges", request.permissionChanges());
        map.put("dailyReports", request.dailyReports());
        map.put("bedtimeReminders", request.bedtimeReminders());
        map.put("syncErrors", request.syncErrors());
        user.setNotificationPreferences(map);
        userRepository.save(user);
        return request;
    }
}
