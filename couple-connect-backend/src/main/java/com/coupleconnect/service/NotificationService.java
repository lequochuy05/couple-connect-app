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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final CoupleAuthorizationService authorizationService;
    private final RealtimeLocationSocketHandler realtimeLocationSocketHandler;
    private final FcmPushService fcmPushService;
    private final DomainDtoMapper mapper;
    private final Clock clock;

    public NotificationService(
            NotificationRepository notificationRepository,
            UserRepository userRepository,
            CoupleAuthorizationService authorizationService,
            RealtimeLocationSocketHandler realtimeLocationSocketHandler,
            FcmPushService fcmPushService,
            DomainDtoMapper mapper,
            Clock clock
    ) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.authorizationService = authorizationService;
        this.realtimeLocationSocketHandler = realtimeLocationSocketHandler;
        this.fcmPushService = fcmPushService;
        this.mapper = mapper;
        this.clock = clock;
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
        entity.setDeliveryStatus(fcmPushService.isReady() ? NotificationDeliveryStatus.PENDING : NotificationDeliveryStatus.SKIPPED);
        entity = notificationRepository.save(entity);
        NotificationResponse response = mapper.toNotificationResponse(entity);
        realtimeLocationSocketHandler.pushPartnerNotification(recipientUserId, response);

        NotificationDeliveryStatus fcmStatus = fcmPushService.dispatchNotification(recipientUserId, response);
        if (fcmStatus != entity.getDeliveryStatus()) {
            entity.setDeliveryStatus(fcmStatus);
            if (fcmStatus == NotificationDeliveryStatus.SENT) {
                entity.setSentAt(clock.instant());
            }
            notificationRepository.save(entity);
        }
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

    public NotificationResponse sendLovePing(UUID senderUserId, String customMessage) {
        CouplePairEntity pair = authorizationService.requireActivePair(senderUserId);
        UUID partnerId = pair.partnerOf(senderUserId);
        UserEntity sender = userRepository.findById(senderUserId)
                .orElseThrow(() -> new ResourceNotFoundException("USER_NOT_FOUND", "User not found"));

        String title = "Nhắn iu từ " + sender.getDisplayName() + " \uD83D\uDC95";
        String body = (customMessage != null && !customMessage.isBlank())
                ? customMessage.trim()
                : "Nhớ bạn quá chừng \uD83E\uDD7A\uD83D\uDC95";

        NotificationResponse created = createNotification(
                partnerId,
                senderUserId,
                pair.getId(),
                "LOVE_PING",
                "coupleEvents",
                title,
                body,
                Map.of("pairId", pair.getId().toString())
        );

        if (created == null) {
            return new NotificationResponse(UUID.randomUUID(), "LOVE_PING", title, body, false, clock.instant());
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
