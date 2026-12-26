package com.coupleconnect.service;

import com.coupleconnect.common.TimezoneUtil;
import com.coupleconnect.dto.response.CoupleActivityComparisonResponse;
import com.coupleconnect.dto.response.CoupleDashboardResponse;
import com.coupleconnect.dto.response.DailyScreenTimeResponse;
import com.coupleconnect.dto.response.LatestLocationsResponse;
import com.coupleconnect.dto.response.NotificationResponse;
import com.coupleconnect.dto.response.PartnerBatteryStatusResponse;
import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.DeviceEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.repository.DeviceRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class CoupleDashboardService {

    private final CoupleAuthorizationService authorizationService;
    private final UserService userService;
    private final LocationService locationService;
    private final ScreenTimeService screenTimeService;
    private final ActivityService activityService;
    private final NotificationService notificationService;
    private final DeviceRepository deviceRepository;
    private final PartnerSyncWakeupService partnerSyncWakeupService;
    private final Clock clock;

    public CoupleDashboardService(
            CoupleAuthorizationService authorizationService,
            UserService userService,
            LocationService locationService,
            ScreenTimeService screenTimeService,
            ActivityService activityService,
            NotificationService notificationService,
            DeviceRepository deviceRepository,
            PartnerSyncWakeupService partnerSyncWakeupService,
            Clock clock
    ) {
        this.authorizationService = authorizationService;
        this.userService = userService;
        this.locationService = locationService;
        this.screenTimeService = screenTimeService;
        this.activityService = activityService;
        this.notificationService = notificationService;
        this.deviceRepository = deviceRepository;
        this.partnerSyncWakeupService = partnerSyncWakeupService;
        this.clock = clock;
    }

    public CoupleDashboardResponse getDashboard(UUID userId) {
        UserEntity self = userService.requireActiveUser(userId);
        LocalDate todayLocal = LocalDate.now(clock.withZone(TimezoneUtil.safeZone(self.getTimezone())));

        var pairOpt = authorizationService.findActivePair(userId);
        boolean paired = pairOpt.isPresent();

        if (paired) {
            try {
                partnerSyncWakeupService.requestPartnerSyncIfStale(userId, false);
            } catch (Exception ignored) {
                // Non-fatal: dashboard read must never fail because of background wake-up
            }
        }

        Instant selfLastSync = latestDeviceSync(userId);
        Instant partnerLastSync = pairOpt
                .map(pair -> latestDeviceSync(pair.partnerOf(userId)))
                .orElse(null);

        LatestLocationsResponse locations = locationService.getLatestLocations(userId, pairOpt);
        DailyScreenTimeResponse screenTime = screenTimeService.getDailyScreenTime(
                userId, todayLocal, pairOpt, self, selfLastSync, partnerLastSync);
        CoupleActivityComparisonResponse nighttime = activityService.getDailyActivity(userId, todayLocal, pairOpt, self);
        PartnerBatteryStatusResponse partnerBattery = locations.partnerBattery();

        List<NotificationResponse> recent = notificationService.listNotifications(userId, 0, 5).items();

        return new CoupleDashboardResponse(
                paired,
                pairOpt.map(CouplePairEntity::getRelationshipStartedAt).orElse(null),
                locations,
                screenTime,
                nighttime,
                selfLastSync,
                partnerLastSync,
                partnerBattery,
                recent
        );
    }

    public boolean requestPartnerSync(UUID userId) {
        return partnerSyncWakeupService.requestPartnerSyncIfStale(userId, true);
    }

    private Instant latestDeviceSync(UUID userId) {
        return deviceRepository.findFirstByUserIdAndActiveTrueOrderByLastSyncAtDesc(userId)
                .map(DeviceEntity::getLastSyncAt)
                .orElse(null);
    }
}
