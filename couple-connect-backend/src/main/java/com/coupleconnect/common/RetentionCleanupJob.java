package com.coupleconnect.common;

import com.coupleconnect.repository.ActivitySummaryRepository;
import com.coupleconnect.repository.AppUsageRecordRepository;
import com.coupleconnect.repository.CoupleInvitationRepository;
import com.coupleconnect.repository.LocationRecordRepository;
import com.coupleconnect.repository.NotificationRepository;
import com.coupleconnect.repository.PasswordResetTokenRepository;
import com.coupleconnect.repository.RefreshTokenRepository;
import com.coupleconnect.repository.ScreenTimeRecordRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class RetentionCleanupJob {

    private static final Logger log = LoggerFactory.getLogger(RetentionCleanupJob.class);

    private final LocationRecordRepository locationRecordRepository;
    private final AppUsageRecordRepository appUsageRecordRepository;
    private final ScreenTimeRecordRepository screenTimeRecordRepository;
    private final ActivitySummaryRepository activitySummaryRepository;
    private final NotificationRepository notificationRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final CoupleInvitationRepository coupleInvitationRepository;
    private final Clock clock;

    public RetentionCleanupJob(
            LocationRecordRepository locationRecordRepository,
            AppUsageRecordRepository appUsageRecordRepository,
            ScreenTimeRecordRepository screenTimeRecordRepository,
            ActivitySummaryRepository activitySummaryRepository,
            NotificationRepository notificationRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordResetTokenRepository passwordResetTokenRepository,
            CoupleInvitationRepository coupleInvitationRepository,
            Clock clock
    ) {
        this.locationRecordRepository = locationRecordRepository;
        this.appUsageRecordRepository = appUsageRecordRepository;
        this.screenTimeRecordRepository = screenTimeRecordRepository;
        this.activitySummaryRepository = activitySummaryRepository;
        this.notificationRepository = notificationRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.coupleInvitationRepository = coupleInvitationRepository;
        this.clock = clock;
    }

    @Scheduled(cron = "0 0 3 * * *", zone = "UTC")
    public void purgeExpiredData() {
        Instant now = clock.instant();
        LocalDate todayUtc = LocalDate.ofInstant(now, ZoneOffset.UTC);

        long deletedLocations = locationRecordRepository.deleteByRecordedAtBefore(now.minus(90, ChronoUnit.DAYS));
        long deletedAppUsage = appUsageRecordRepository.deleteByLocalDateBefore(todayUtc.minusDays(90));
        long deletedScreenTime = screenTimeRecordRepository.deleteByLocalDateBefore(todayUtc.minusDays(365));
        long deletedSummaries = activitySummaryRepository.deleteByLocalDateBefore(todayUtc.minusDays(365));
        long deletedNotifications = notificationRepository.deleteByReadTrueAndCreatedAtBefore(now.minus(180, ChronoUnit.DAYS));
        long deletedTokens = refreshTokenRepository.deleteByExpiresAtBefore(now.minus(30, ChronoUnit.DAYS));
        long deletedResetTokens = passwordResetTokenRepository.deleteByExpiresAtBefore(now.minus(30, ChronoUnit.DAYS));
        long deletedInvites = coupleInvitationRepository.deleteByExpiresAtBefore(now.minus(30, ChronoUnit.DAYS));

        log.info(
                "Retention purge complete: locations={}, appUsage={}, screenTime={}, summaries={}, notifications={}, tokens={}/{}/{}",
                deletedLocations, deletedAppUsage, deletedScreenTime, deletedSummaries,
                deletedNotifications, deletedTokens, deletedResetTokens, deletedInvites
        );
    }
}
