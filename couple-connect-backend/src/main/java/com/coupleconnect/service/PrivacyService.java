package com.coupleconnect.service;

import com.coupleconnect.common.OsPermissionStatus;
import com.coupleconnect.dto.request.DeleteAccountRequest;
import com.coupleconnect.dto.request.UpdatePrivacySettingsRequest;
import com.coupleconnect.dto.response.PrivacySettingsResponse;
import com.coupleconnect.entity.DeviceEntity;
import com.coupleconnect.entity.DevicePermissionEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.exception.ResourceNotFoundException;
import com.coupleconnect.exception.UnauthorizedException;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.ActivitySummaryRepository;
import com.coupleconnect.repository.AppUsageRecordRepository;
import com.coupleconnect.repository.CoupleInvitationRepository;
import com.coupleconnect.repository.DevicePermissionRepository;
import com.coupleconnect.repository.DeviceRepository;
import com.coupleconnect.repository.GeofenceRepository;
import com.coupleconnect.repository.LocationRecordRepository;
import com.coupleconnect.repository.NotificationRepository;
import com.coupleconnect.repository.PasswordResetTokenRepository;
import com.coupleconnect.repository.RefreshTokenRepository;
import com.coupleconnect.repository.ScreenTimeRecordRepository;
import com.coupleconnect.repository.SleepScheduleRepository;
import com.coupleconnect.repository.UserRepository;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class PrivacyService {

    private final DeviceRepository deviceRepository;
    private final DevicePermissionRepository permissionRepository;
    private final UserRepository userRepository;
    private final LocationRecordRepository locationRecordRepository;
    private final GeofenceRepository geofenceRepository;
    private final ScreenTimeRecordRepository screenTimeRecordRepository;
    private final AppUsageRecordRepository appUsageRecordRepository;
    private final SleepScheduleRepository sleepScheduleRepository;
    private final ActivitySummaryRepository activitySummaryRepository;
    private final NotificationRepository notificationRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final CoupleInvitationRepository coupleInvitationRepository;
    private final UserService userService;
    private final AuthService authService;
    private final CoupleAuthorizationService authorizationService;
    private final CoupleService coupleService;
    private final NotificationService notificationService;
    private final PasswordEncoder passwordEncoder;
    private final DomainDtoMapper mapper;
    private final Clock clock;

    public PrivacyService(
            DeviceRepository deviceRepository,
            DevicePermissionRepository permissionRepository,
            UserRepository userRepository,
            LocationRecordRepository locationRecordRepository,
            GeofenceRepository geofenceRepository,
            ScreenTimeRecordRepository screenTimeRecordRepository,
            AppUsageRecordRepository appUsageRecordRepository,
            SleepScheduleRepository sleepScheduleRepository,
            ActivitySummaryRepository activitySummaryRepository,
            NotificationRepository notificationRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordResetTokenRepository passwordResetTokenRepository,
            CoupleInvitationRepository coupleInvitationRepository,
            UserService userService,
            AuthService authService,
            CoupleAuthorizationService authorizationService,
            CoupleService coupleService,
            NotificationService notificationService,
            PasswordEncoder passwordEncoder,
            DomainDtoMapper mapper,
            Clock clock
    ) {
        this.deviceRepository = deviceRepository;
        this.permissionRepository = permissionRepository;
        this.userRepository = userRepository;
        this.locationRecordRepository = locationRecordRepository;
        this.geofenceRepository = geofenceRepository;
        this.screenTimeRecordRepository = screenTimeRecordRepository;
        this.appUsageRecordRepository = appUsageRecordRepository;
        this.sleepScheduleRepository = sleepScheduleRepository;
        this.activitySummaryRepository = activitySummaryRepository;
        this.notificationRepository = notificationRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.coupleInvitationRepository = coupleInvitationRepository;
        this.userService = userService;
        this.authService = authService;
        this.authorizationService = authorizationService;
        this.coupleService = coupleService;
        this.notificationService = notificationService;
        this.passwordEncoder = passwordEncoder;
        this.mapper = mapper;
        this.clock = clock;
    }

    public PrivacySettingsResponse getSettings(UUID userId) {
        DevicePermissionEntity perm = permissionRepository.findFirstByUserIdOrderByUpdatedAtDesc(userId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "DEVICE_NOT_REGISTERED",
                        "No registered Android device found for user"
                ));
        return mapper.toPrivacySettingsResponse(perm);
    }

    public PrivacySettingsResponse updateSettings(UUID userId, UpdatePrivacySettingsRequest request) {
        DeviceEntity device = deviceRepository.findByIdAndUserId(request.deviceId(), userId)
                .orElseThrow(() -> new ResourceNotFoundException("DEVICE_NOT_FOUND", "Registered device not found"));

        DevicePermissionEntity perm = permissionRepository.findByDeviceId(device.getId())
                .orElseGet(() -> {
                    DevicePermissionEntity created = new DevicePermissionEntity();
                    created.setUserId(userId);
                    created.setDeviceId(device.getId());
                    return created;
                });

        List<String> changes = new ArrayList<>();
        if (request.locationSharingEnabled() != null && perm.isLocationSharingEnabled() != request.locationSharingEnabled()) {
            perm.setLocationSharingEnabled(request.locationSharingEnabled());
            changes.add(request.locationSharingEnabled() ? "đã bật chia sẻ vị trí GPS" : "đã tắt chia sẻ vị trí GPS");
        }
        if (request.screenTimeSharingEnabled() != null && perm.isScreenTimeSharingEnabled() != request.screenTimeSharingEnabled()) {
            perm.setScreenTimeSharingEnabled(request.screenTimeSharingEnabled());
            changes.add(request.screenTimeSharingEnabled() ? "đã bật chia sẻ Screen Time" : "đã tắt chia sẻ Screen Time");
        }
        if (request.hideAppNamesInNighttime() != null && perm.isHideAppNamesInNighttime() != request.hideAppNamesInNighttime()) {
            perm.setHideAppNamesInNighttime(request.hideAppNamesInNighttime());
            changes.add(request.hideAppNamesInNighttime() ? "đã bật ẩn tên ứng dụng ban đêm" : "đã hiện tên ứng dụng ban đêm");
        }
        if (request.geofenceAlertsEnabled() != null) {
            perm.setGeofenceAlertsEnabled(request.geofenceAlertsEnabled());
        }
        if (request.osLocationForeground() != null) {
            perm.setOsLocationForeground(request.osLocationForeground());
        }
        if (request.osLocationBackground() != null && perm.getOsLocationBackground() != request.osLocationBackground()) {
            perm.setOsLocationBackground(request.osLocationBackground());
            changes.add(request.osLocationBackground() == OsPermissionStatus.GRANTED
                    ? "đã bật định vị chạy nền"
                    : "đã tắt định vị chạy nền");
        }
        if (request.osUsageAccess() != null && perm.getOsUsageAccess() != request.osUsageAccess()) {
            perm.setOsUsageAccess(request.osUsageAccess());
            changes.add(request.osUsageAccess() == OsPermissionStatus.GRANTED
                    ? "đã cấp quyền Usage Access"
                    : "đã tắt quyền Usage Access");
        }
        if (request.osNotifications() != null) {
            perm.setOsNotifications(request.osNotifications());
        }
        if (request.batteryOptimizationExempt() != null) {
            perm.setBatteryOptimizationExempt(request.batteryOptimizationExempt());
        }

        boolean changed = !changes.isEmpty();
        if (changed) {
            perm.setLastConsentChangedAt(clock.instant());
        }

        perm = permissionRepository.save(perm);

        if (changed) {
            UserEntity actor = userService.requireActiveUser(userId);
            String title = changes.size() == 1 && changes.get(0).contains("GPS")
                    ? "Cập nhật vị trí"
                    : changes.size() == 1 && (changes.get(0).contains("Screen Time") || changes.get(0).contains("Usage Access"))
                    ? "Cập nhật Screen Time"
                    : "Cập nhật quyền chia sẻ";
            String body = actor.getDisplayName() + " " + String.join(", ", changes) + ".";
            authorizationService.findActivePair(userId).ifPresent(pair ->
                    notificationService.createNotification(
                            pair.partnerOf(userId),
                            userId,
                            pair.getId(),
                            "PERMISSION_CHANGED",
                            "permissionChanges",
                            title,
                            body,
                            Map.of("pairId", pair.getId().toString())
                    )
            );
        }

        return mapper.toPrivacySettingsResponse(perm);
    }

    public void deleteAccount(UUID userId, DeleteAccountRequest request) {
        UserEntity user = userService.requireActiveUser(userId);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new UnauthorizedException("INVALID_PASSWORD", "Current password is incorrect");
        }

        authorizationService.findActivePair(userId).ifPresent(ignored -> coupleService.disconnectMyCouple(userId));
        authService.revokeAllForUser(userId, "ACCOUNT_DELETED");

        permissionRepository.deleteByUserId(userId);
        deviceRepository.deleteByUserId(userId);
        locationRecordRepository.deleteByUserId(userId);
        geofenceRepository.deleteByUserId(userId);
        appUsageRecordRepository.deleteByUserId(userId);
        screenTimeRecordRepository.deleteByUserId(userId);
        sleepScheduleRepository.deleteByUserId(userId);
        activitySummaryRepository.deleteByUserId(userId);
        notificationRepository.deleteByRecipientUserId(userId);
        refreshTokenRepository.deleteByUserId(userId);
        passwordResetTokenRepository.deleteByUserId(userId);
        coupleInvitationRepository.deleteByInviterId(userId);
        userRepository.delete(user);
    }
}
