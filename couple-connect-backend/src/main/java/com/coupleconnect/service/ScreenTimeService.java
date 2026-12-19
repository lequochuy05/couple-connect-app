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
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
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
        Set<UUID> syncedDeviceIds = new LinkedHashSet<>();
        SleepScheduleEntity schedule = sleepScheduleRepository.findByUserId(userId).orElse(null);

        for (DailyScreenTimeSyncItem day : request.days()) {
            syncedDeviceIds.add(day.deviceId());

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

            long appNightSum = 0L;
            Instant latestActivityAt = day.lastRecordedActivityAt();
            String latestAppLabel = day.lastRecordedAppLabel();
            Instant fallbackNightAt = null;
            String fallbackNightLabel = null;

            Map<String, AppUsageRecordEntity> existingAppsByPkg = new LinkedHashMap<>();
            if (!day.apps().isEmpty()) {
                for (AppUsageRecordEntity existing : appUsageRecordRepository
                        .findByUserIdAndDeviceIdAndLocalDate(userId, day.deviceId(), day.localDate())) {
                    if (existing.getPackageName() != null) {
                        existingAppsByPkg.putIfAbsent(existing.getPackageName(), existing);
                    }
                }
            }

            List<AppUsageRecordEntity> appsToSave = new ArrayList<>(day.apps().size());
            for (AppUsageInput appInput : day.apps()) {
                AppUsageRecordEntity app = existingAppsByPkg.computeIfAbsent(
                        appInput.packageName(),
                        ignored -> new AppUsageRecordEntity()
                );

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
                appsToSave.add(app);

                appNightSum += appInput.nighttimeMs();
                if (appInput.nighttimeMs() > 0L
                        && appInput.lastUsedAt() != null
                        && (fallbackNightAt == null || appInput.lastUsedAt().isAfter(fallbackNightAt))) {
                    fallbackNightAt = appInput.lastUsedAt();
                    fallbackNightLabel = appInput.appLabel();
                }
            }
            if (!appsToSave.isEmpty()) {
                appUsageRecordRepository.saveAll(appsToSave);
            }

            long postBedtimeTotalMs = day.postBedtimeUsageMs() != null ? day.postBedtimeUsageMs() : appNightSum;
            if (postBedtimeTotalMs <= 0L) {
                latestActivityAt = null;
                latestAppLabel = null;
            } else if (latestActivityAt == null) {
                latestActivityAt = fallbackNightAt;
                latestAppLabel = fallbackNightLabel;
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

        for (UUID devId : syncedDeviceIds) {
            deviceService.touchLastSync(userId, devId);
        }

        return new BatchSyncAckResponse(accepted, 0, clock.instant());
    }
    public DailyScreenTimeResponse getDailyScreenTime(UUID userId, LocalDate date) {
        UserEntity selfUser = userService.requireActiveUser(userId);
        Optional<CouplePairEntity> pairOpt = authorizationService.findActivePair(userId);
        Instant selfLastSync = latestDeviceSync(userId);
        Instant partnerLastSync = pairOpt
                .map(pair -> latestDeviceSync(pair.partnerOf(userId)))
                .orElse(null);
        return getDailyScreenTime(userId, date, pairOpt, selfUser, selfLastSync, partnerLastSync);
    }

    public DailyScreenTimeResponse getDailyScreenTime(
            UUID userId,
            LocalDate date,
            Optional<CouplePairEntity> pairOpt,
            UserEntity selfUser,
            Instant selfLastSync,
            Instant partnerLastSync
    ) {
        UserScreenTimeSummaryResponse self = buildUserSummary(userId, date, false, selfUser, selfLastSync);
        UserScreenTimeSummaryResponse partner = buildPartnerSummary(userId, date, pairOpt, partnerLastSync);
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

    private UserScreenTimeSummaryResponse buildPartnerSummary(
            UUID requesterId,
            LocalDate date,
            Optional<CouplePairEntity> pairOpt,
            Instant partnerLastSync
    ) {
        if (pairOpt.isEmpty()) {
            return new UserScreenTimeSummaryResponse(TelemetryStatus.SHARING_DISABLED, date, "UTC", null, List.of(), null);
        }
        UUID partnerId = pairOpt.get().partnerOf(requesterId);
        UserEntity partner = userService.requireActiveUser(partnerId);
        if (!authorizationService.canReadPartnerScreenTime(partnerId)) {
            return new UserScreenTimeSummaryResponse(
                    TelemetryStatus.SHARING_DISABLED, date, partner.getTimezone(), null, List.of(), null);
        }
        return buildUserSummary(partnerId, date, false, partner, partnerLastSync);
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

    private UserScreenTimeSummaryResponse buildUserSummary(
            UUID userId,
            LocalDate date,
            boolean hideAppNames,
            UserEntity user,
            Instant lastSync
    ) {
        List<ScreenTimeRecordEntity> records = screenTimeRecordRepository
                .findByUserIdAndLocalDateBetweenOrderByLocalDateAsc(userId, date, date);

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
        return deviceRepository.findFirstByUserIdAndActiveTrueOrderByLastSyncAtDesc(userId)
                .map(DeviceEntity::getLastSyncAt)
                .orElse(null);
    }
}
