package com.coupleconnect.service;

import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.DeviceEntity;
import com.coupleconnect.repository.DeviceRepository;
import com.coupleconnect.websocket.RealtimeLocationSocketHandler;
import jakarta.annotation.PreDestroy;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class PartnerSyncWakeupService {

    private static final Logger log = LoggerFactory.getLogger(PartnerSyncWakeupService.class);
    static final Duration STALE_SYNC_THRESHOLD = Duration.ofMinutes(3);
    static final Duration AUTO_WAKEUP_COOLDOWN = Duration.ofMinutes(5);
    static final Duration FORCE_WAKEUP_COOLDOWN = Duration.ofSeconds(60);

    private final CoupleAuthorizationService authorizationService;
    private final DeviceRepository deviceRepository;
    private final FcmPushService fcmPushService;
    private final RealtimeLocationSocketHandler realtimeLocationSocketHandler;
    private final Clock clock;
    private final Executor wakeupExecutor;
    private final ExecutorService ownedExecutor;
    private final ConcurrentHashMap<UUID, Instant> lastWakeupByPartner = new ConcurrentHashMap<>();

    @Autowired
    public PartnerSyncWakeupService(
            CoupleAuthorizationService authorizationService,
            DeviceRepository deviceRepository,
            FcmPushService fcmPushService,
            RealtimeLocationSocketHandler realtimeLocationSocketHandler,
            Clock clock
    ) {
        this.authorizationService = authorizationService;
        this.deviceRepository = deviceRepository;
        this.fcmPushService = fcmPushService;
        this.realtimeLocationSocketHandler = realtimeLocationSocketHandler;
        this.clock = clock;
        this.ownedExecutor = Executors.newFixedThreadPool(2, runnable -> {
            Thread thread = new Thread(runnable, "partner-sync-wakeup");
            thread.setDaemon(true);
            return thread;
        });
        this.wakeupExecutor = this.ownedExecutor;
    }

    PartnerSyncWakeupService(
            CoupleAuthorizationService authorizationService,
            DeviceRepository deviceRepository,
            FcmPushService fcmPushService,
            RealtimeLocationSocketHandler realtimeLocationSocketHandler,
            Clock clock,
            Executor wakeupExecutor
    ) {
        this.authorizationService = authorizationService;
        this.deviceRepository = deviceRepository;
        this.fcmPushService = fcmPushService;
        this.realtimeLocationSocketHandler = realtimeLocationSocketHandler;
        this.clock = clock;
        this.ownedExecutor = null;
        this.wakeupExecutor = wakeupExecutor;
    }

    public boolean requestPartnerSyncIfStale(UUID requesterUserId, boolean force) {
        if (requesterUserId == null) {
            return false;
        }
        Optional<CouplePairEntity> pairOpt = authorizationService.findActivePair(requesterUserId);
        if (pairOpt.isEmpty()) {
            return false;
        }
        UUID partnerId = pairOpt.get().partnerOf(requesterUserId);
        Instant now = clock.instant();

        if (!force) {
            Instant lastSyncAt = deviceRepository.findFirstByUserIdAndActiveTrueOrderByLastSyncAtDesc(partnerId)
                    .map(DeviceEntity::getLastSyncAt)
                    .orElse(null);
            if (lastSyncAt != null && Duration.between(lastSyncAt, now).compareTo(STALE_SYNC_THRESHOLD) < 0) {
                return false;
            }
        }

        Duration cooldown = force ? FORCE_WAKEUP_COOLDOWN : AUTO_WAKEUP_COOLDOWN;
        AtomicBoolean allowed = new AtomicBoolean(false);
        lastWakeupByPartner.compute(partnerId, (id, previous) -> {
            if (previous == null || !Duration.between(previous, now).minus(cooldown).isNegative()) {
                allowed.set(true);
                return now;
            }
            return previous;
        });

        if (!allowed.get()) {
            return false;
        }

        String reason = force ? "partner_manual_refresh" : "partner_dashboard_view";
        try {
            realtimeLocationSocketHandler.pushSyncTelemetryRequest(partnerId, reason);
        } catch (Exception ex) {
            log.debug("Failed to push WS sync telemetry request partnerId={}", partnerId, ex);
        }

        try {
            wakeupExecutor.execute(() -> {
                try {
                    fcmPushService.dispatchSilentSyncWakeup(partnerId, reason);
                } catch (Exception ex) {
                    log.debug("Failed to dispatch silent FCM sync wakeup partnerId={}", partnerId, ex);
                }
            });
        } catch (Exception ex) {
            log.debug("Failed to schedule silent FCM sync wakeup partnerId={}", partnerId, ex);
        }

        return true;
    }

    @PreDestroy
    void shutdown() {
        if (ownedExecutor != null) {
            ownedExecutor.shutdownNow();
        }
    }
}
