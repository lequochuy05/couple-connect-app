package com.coupleconnect.service;

import com.coupleconnect.common.TelemetryStatus;
import com.coupleconnect.common.TimezoneUtil;
import com.coupleconnect.dto.request.AppUsageInput;
import com.coupleconnect.dto.request.DailyScreenTimeSyncItem;
import com.coupleconnect.dto.request.ScreenTimeSyncRequest;
import com.coupleconnect.dto.response.AppUsageResponse;
import com.coupleconnect.dto.response.BatchSyncAckResponse;
import com.coupleconnect.dto.response.DailyScreenTimeResponse;
import com.coupleconnect.dto.response.PeriodScreenTimeResponse;
import com.coupleconnect.dto.response.UserScreenTimeSummaryResponse;
import com.coupleconnect.entity.ActivitySummaryEntity;
import com.coupleconnect.entity.AppUsageRecordEntity;
import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.DeviceEntity;
import com.coupleconnect.entity.ScreenTimeRecordEntity;
import com.coupleconnect.entity.SleepScheduleEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.exception.ForbiddenOperationException;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.ActivitySummaryRepository;
import com.coupleconnect.repository.AppUsageRecordRepository;
import com.coupleconnect.repository.DeviceRepository;
import com.coupleconnect.repository.ScreenTimeRecordRepository;
import com.coupleconnect.repository.SleepScheduleRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class ScreenTimeService {

    private final ScreenTimeRecordRepository screenTimeRecordRepository;
    private final AppUsageRecordRepository appUsageRecordRepository;
    private final ActivitySummaryRepository activitySummaryRepository;
    private final SleepScheduleRepository sleepScheduleRepository;
    private final DeviceRepository deviceRepository;
    private final DeviceService deviceService;
    private final UserService userService;
    private final CoupleAuthorizationService authorizationService;
    private final DomainDtoMapper mapper;
    private final Clock clock;

    public ScreenTimeService(
            ScreenTimeRecordRepository screenTimeRecordRepository,
            AppUsageRecordRepository appUsageRecordRepository,
            ActivitySummaryRepository activitySummaryRepository,
            SleepScheduleRepository sleepScheduleRepository,
            DeviceRepository deviceRepository,
            DeviceService deviceService,
            UserService userService,
            CoupleAuthorizationService authorizationService,
            DomainDtoMapper mapper,
            Clock clock
    ) {
        this.screenTimeRecordRepository = screenTimeRecordRepository;
        this.appUsageRecordRepository = appUsageRecordRepository;
        this.activitySummaryRepository = activitySummaryRepository;
        this.sleepScheduleRepository = sleepScheduleRepository;
        this.deviceRepository = deviceRepository;
        this.deviceService = deviceService;
        this.userService = userService;
        this.authorizationService = authorizationService;
        this.mapper = mapper;
        this.clock = clock;
    }
    public BatchSyncAckResponse syncScreenTime(UUID userId, ScreenTimeSyncRequest request) {
        int accepted = 0;
        UUID lastDeviceId = null;
        SleepScheduleEntity schedule = sleepScheduleRepository.findByUserId(userId).orElse(null);

        for (DailyScreenTimeSyncItem day : request.days()) {
            lastDeviceId = day.deviceId();
            deviceService.touchLastSync(userId, day.deviceId());

            String safeZone = TimezoneUtil.safeZone(day.timezone()).getId();
            ScreenTimeRecordEntity record = screenTimeRecordRepository
                    .findByUserIdAndDeviceIdAndLocalDate(userId, day.deviceId(), day.localDate())
                    .orElseGet(ScreenTimeRecordEntity::new);

            record.setUserId(userId);
            record.setDeviceId(day.deviceId());
            record.setLocalDate(day.localDate());
            record.setTimezone(safeZone);
            record.setTotalForegroundMs(day.totalForegroundMs());
            record.setAppLaunchCount(day.appLaunchCount());
            record.setTelemetryStatus(day.telemetryStatus());
            record.setCollectedAt(day.collectedAt());
            screenTimeRecordRepository.save(record);

            long postBedtimeTotalMs = 0L;
            Instant latestActivityAt = day.lastRecordedActivityAt();
            String latestAppLabel = day.lastRecordedAppLabel();

            for (AppUsageInput appInput : day.apps()) {
                AppUsageRecordEntity app = appUsageRecordRepository
                        .findByUserIdAndDeviceIdAndLocalDateAndPackageName(
                                userId, day.deviceId(), day.localDate(), appInput.packageName())
                        .orElseGet(AppUsageRecordEntity::new);

                app.setUserId(userId);
                app.setDeviceId(day.deviceId());
                app.setLocalDate(day.localDate());
                app.setPackageName(appInput.packageName());
                app.setAppLabel(appInput.appLabel());
                app.setAppCategory(appInput.appCategory() != null && !appInput.appCategory().isBlank()
                        ? appInput.appCategory() : "OTHER");
                app.setForegroundMs(appInput.foregroundMs());
                app.setNighttimeMs(appInput.nighttimeMs());
                app.setLastUsedAt(appInput.lastUsedAt());
                appUsageRecordRepository.save(app);

                postBedtimeTotalMs += appInput.nighttimeMs();
                if (appInput.lastUsedAt() != null && (latestActivityAt == null || appInput.lastUsedAt().isAfter(latestActivityAt))) {
                    latestActivityAt = appInput.lastUsedAt();
                    latestAppLabel = appInput.appLabel();
                }
            }

            // Recompute strictly factual daily & nighttime ActivitySummary (zero sleep inference)
            ActivitySummaryEntity summary = activitySummaryRepository
                    .findByUserIdAndLocalDate(userId, day.localDate())
                    .orElseGet(ActivitySummaryEntity::new);
            summary.setUserId(userId);
            summary.setLocalDate(day.localDate());
            summary.setTimezone(safeZone);
            if (schedule != null) {
                summary.setExpectedBedtime(schedule.getExpectedBedtime());
                summary.setExpectedWakeTime(schedule.getExpectedWakeTime());
            }
            summary.setTotalScreenTimeMs(day.totalForegroundMs());
            summary.setPostBedtimeUsageMs(Math.min(postBedtimeTotalMs, 86_400_000L));
            summary.setLastRecordedActivityAt(latestActivityAt);
            summary.setLastRecordedAppLabel(latestAppLabel);
            summary.setTelemetryStatus(day.telemetryStatus());
            summary.setComputedAt(clock.instant());
            activitySummaryRepository.save(summary);

            accepted++;
        }

        if (lastDeviceId != null) {
            deviceService.touchLastSync(userId, lastDeviceId);
        }

        return new BatchSyncAckResponse(accepted, 0, clock.instant());
    }
    public DailyScreenTimeResponse getDailyScreenTime(UUID userId, LocalDate date) {
        UserScreenTimeSummaryResponse self = buildUserSummary(userId, date, false);
        UserScreenTimeSummaryResponse partner = buildPartnerSummary(userId, date);
        return new DailyScreenTimeResponse(self, partner);
    }
    public PeriodScreenTimeResponse getPeriodScreenTime(UUID userId, LocalDate endDate, String range) {
        String normalizedRange = "MONTHLY".equalsIgnoreCase(range) ? "MONTHLY" : "WEEKLY";
        int days = "MONTHLY".equals(normalizedRange) ? 30 : 7;
        LocalDate end = endDate != null ? endDate : LocalDate.now(clock);
        LocalDate start = end.minusDays(days - 1L);

        List<UserScreenTimeSummaryResponse> selfSeries = buildUserSeries(userId, start, end);
        List<UserScreenTimeSummaryResponse> partnerSeries = buildPartnerSeries(userId, start, end);

        return new PeriodScreenTimeResponse(normalizedRange, selfSeries, partnerSeries);
    }
    public List<AppUsageResponse> getApplications(UUID userId, String target, LocalDate date) {
        String normalized = (target == null || target.isBlank()) ? "SELF" : target.trim().toUpperCase();
        UUID targetUserId;
        if ("PARTNER".equals(normalized)) {
            CouplePairEntity pair = authorizationService.requireActivePair(userId);
            UUID partnerId = pair.partnerOf(userId);
            if (!authorizationService.canReadPartnerScreenTime(partnerId)) {
                throw new ForbiddenOperationException("SHARING_DISABLED", "Partner has disabled Screen Time sharing");
            }
            targetUserId = partnerId;
        } else {
            targetUserId = userId;
        }

        return deduplicateByPackage(
                appUsageRecordRepository.findByUserIdAndLocalDateOrderByForegroundMsDesc(targetUserId, date)
        )
                .stream()
                .map(mapper::toAppUsageResponse)
                .toList();
    }

    private UserScreenTimeSummaryResponse buildPartnerSummary(UUID requesterId, LocalDate date) {
        var pairOpt = authorizationService.findActivePair(requesterId);
        if (pairOpt.isEmpty()) {
            return new UserScreenTimeSummaryResponse(TelemetryStatus.SHARING_DISABLED, date, "UTC", null, List.of(), null);
        }
        UUID partnerId = pairOpt.get().partnerOf(requesterId);
        if (!authorizationService.canReadPartnerScreenTime(partnerId)) {
            UserEntity partner = userService.requireActiveUser(partnerId);
            return new UserScreenTimeSummaryResponse(
                    TelemetryStatus.SHARING_DISABLED, date, partner.getTimezone(), null, List.of(), null);
        }
        return buildUserSummary(partnerId, date, false);
    }

    private List<UserScreenTimeSummaryResponse> buildPartnerSeries(UUID requesterId, LocalDate start, LocalDate end) {
        var pairOpt = authorizationService.findActivePair(requesterId);
        if (pairOpt.isEmpty()) {
            return List.of();
        }
        UUID partnerId = pairOpt.get().partnerOf(requesterId);
        if (!authorizationService.canReadPartnerScreenTime(partnerId)) {
            return List.of();
        }
        return buildUserSeries(partnerId, start, end);
    }

    private List<UserScreenTimeSummaryResponse> buildUserSeries(UUID userId, LocalDate start, LocalDate end) {
        UserEntity user = userService.requireActiveUser(userId);
        Map<LocalDate, ScreenTimeRecordEntity> byDate = screenTimeRecordRepository
                .findByUserIdAndLocalDateBetweenOrderByLocalDateAsc(userId, start, end)
                .stream()
                .collect(Collectors.toMap(
                        ScreenTimeRecordEntity::getLocalDate,
                        Function.identity(),
                        (a, b) -> a.getCollectedAt().isAfter(b.getCollectedAt()) ? a : b));

        Instant lastSync = latestDeviceSync(userId);
        List<UserScreenTimeSummaryResponse> series = new ArrayList<>();
        for (LocalDate d = start; !d.isAfter(end); d = d.plusDays(1)) {
            ScreenTimeRecordEntity rec = byDate.get(d);
            if (rec == null) {
                series.add(new UserScreenTimeSummaryResponse(
                        TelemetryStatus.NO_RECORDED_USAGE, d, user.getTimezone(), 0L, List.of(), lastSync));
            } else {
                series.add(new UserScreenTimeSummaryResponse(
                        rec.getTelemetryStatus(), d, rec.getTimezone(), rec.getTotalForegroundMs(), List.of(), lastSync));
            }
        }
        return series;
    }

    private UserScreenTimeSummaryResponse buildUserSummary(UUID userId, LocalDate date, boolean hideAppNames) {
        UserEntity user = userService.requireActiveUser(userId);
        List<ScreenTimeRecordEntity> records = screenTimeRecordRepository
                .findByUserIdAndLocalDateBetweenOrderByLocalDateAsc(userId, date, date);
        Instant lastSync = latestDeviceSync(userId);

        if (records.isEmpty()) {
            return new UserScreenTimeSummaryResponse(
                    TelemetryStatus.NO_RECORDED_USAGE, date, user.getTimezone(), null, List.of(), lastSync);
        }
        ScreenTimeRecordEntity latest = records.stream()
                .max(Comparator.comparing(ScreenTimeRecordEntity::getCollectedAt))
                .orElse(records.get(records.size() - 1));
        List<AppUsageResponse> topApps = hideAppNames
                ? List.of()
                : deduplicateByPackage(
                        appUsageRecordRepository.findByUserIdAndLocalDateOrderByForegroundMsDesc(userId, date)
                )
                        .stream()
                        .limit(5)
                        .map(mapper::toAppUsageResponse)
                        .toList();

        return new UserScreenTimeSummaryResponse(
                latest.getTelemetryStatus(),
                date,
                latest.getTimezone(),
                latest.getTotalForegroundMs(),
                topApps,
                lastSync
        );
    }

    private List<AppUsageRecordEntity> deduplicateByPackage(List<AppUsageRecordEntity> rows) {
        Map<String, AppUsageRecordEntity> byPackage = new LinkedHashMap<>();
        for (AppUsageRecordEntity row : rows) {
            if (row.getPackageName() != null) {
                byPackage.putIfAbsent(row.getPackageName(), row);
            }
        }
        return new ArrayList<>(byPackage.values());
    }

    private Instant latestDeviceSync(UUID userId) {
        return deviceRepository.findByUserIdAndActiveTrueOrderByLastSyncAtDesc(userId)
                .stream()
                .findFirst()
                .map(DeviceEntity::getLastSyncAt)
                .orElse(null);
    }
}
