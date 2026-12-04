package com.coupleconnect.service;

import com.coupleconnect.common.AccountStatus;
import com.coupleconnect.common.TimezoneUtil;
import com.coupleconnect.dto.request.LoginRequest;
import com.coupleconnect.dto.request.LogoutRequest;
import com.coupleconnect.dto.request.RefreshRequest;
import com.coupleconnect.dto.request.RegisterRequest;
import com.coupleconnect.dto.response.AuthResponse;
import com.coupleconnect.entity.DeviceEntity;
import com.coupleconnect.entity.RefreshTokenEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.exception.ConflictException;
import com.coupleconnect.exception.UnauthorizedException;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.DeviceRepository;
import com.coupleconnect.repository.RefreshTokenRepository;
import com.coupleconnect.repository.UserRepository;
import com.coupleconnect.security.JwtProperties;
import com.coupleconnect.security.JwtTokenProvider;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final DeviceRepository deviceRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final JwtProperties jwtProperties;
    private final DomainDtoMapper mapper;
    private final Clock clock;

    public AuthService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            DeviceRepository deviceRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            JwtProperties jwtProperties,
            DomainDtoMapper mapper,
            Clock clock
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.deviceRepository = deviceRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.jwtProperties = jwtProperties;
        this.mapper = mapper;
        this.clock = clock;
    }

    public AuthResponse register(RegisterRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("EMAIL_ALREADY_EXISTS", "An account with this email already exists");
        }

        UserEntity user = new UserEntity();
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setDisplayName(request.displayName().trim());
        user.setTimezone(TimezoneUtil.safeZone(request.timezone()).getId());
        user.setAccountStatus(AccountStatus.ACTIVE);
        user = userRepository.save(user);

        return issueTokensForUser(user, null, UUID.randomUUID());
    }

    public AuthResponse login(LoginRequest request) {
        UserEntity user = userRepository.findByEmailIgnoreCase(request.email().trim())
                .filter(u -> u.getAccountStatus() == AccountStatus.ACTIVE)
                .orElseThrow(() -> new UnauthorizedException("INVALID_CREDENTIALS", "Invalid email or password"));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new UnauthorizedException("INVALID_CREDENTIALS", "Invalid email or password");
        }

        UUID deviceId = null;
        if (request.deviceInstallationId() != null && !request.deviceInstallationId().isBlank()) {
            deviceId = deviceRepository.findByInstallationId(request.deviceInstallationId().trim())
                    .filter(d -> d.getUserId().equals(user.getId()))
                    .map(DeviceEntity::getId)
                    .orElse(null);
        }

        return issueTokensForUser(user, deviceId, UUID.randomUUID());
    }

    public AuthResponse refresh(RefreshRequest request) {
        String hash = sha256Hex(request.refreshToken());
        RefreshTokenEntity existing = refreshTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> new UnauthorizedException("INVALID_REFRESH_TOKEN", "Refresh token is invalid"));

        Instant now = clock.instant();
        if (existing.getRevokedAt() != null) {
            // Token reuse detected -> revoke entire token family
            List<RefreshTokenEntity> family = refreshTokenRepository
                    .findByTokenFamilyIdAndRevokedAtIsNull(existing.getTokenFamilyId());
            for (RefreshTokenEntity token : family) {
                token.setRevokedAt(now);
                token.setRevokeReason("REUSE_DETECTED");
            }
            refreshTokenRepository.saveAll(family);
            throw new UnauthorizedException("REFRESH_TOKEN_REUSED", "Refresh token reuse detected; session revoked");
        }

        UserEntity user = userRepository.findById(existing.getUserId()).orElse(null);
        if (existing.getExpiresAt().isBefore(now) || user == null || user.getAccountStatus() != AccountStatus.ACTIVE) {
            existing.setRevokedAt(now);
            existing.setRevokeReason("EXPIRED");
            refreshTokenRepository.save(existing);
            throw new UnauthorizedException("REFRESH_TOKEN_EXPIRED", "Refresh token has expired");
        }

        existing.setRevokedAt(now);
        existing.setRevokeReason("ROTATED");
        refreshTokenRepository.save(existing);

        return issueTokensForUser(user, existing.getDeviceId(), existing.getTokenFamilyId());
    }

    public void logout(LogoutRequest request) {
        String hash = sha256Hex(request.refreshToken());
        refreshTokenRepository.findByTokenHash(hash).ifPresent(token -> {
            if (token.getRevokedAt() == null) {
                token.setRevokedAt(clock.instant());
                token.setRevokeReason("LOGOUT");
                refreshTokenRepository.save(token);
            }
        });
    }

    public void revokeAllForUser(UUID userId, String reason) {
        Instant now = clock.instant();
        List<RefreshTokenEntity> active = refreshTokenRepository.findByUserIdAndRevokedAtIsNull(userId);
        for (RefreshTokenEntity token : active) {
            token.setRevokedAt(now);
            token.setRevokeReason(reason);
        }
        refreshTokenRepository.saveAll(active);
    }

    private AuthResponse issueTokensForUser(UserEntity user, UUID deviceId, UUID familyId) {
        String accessToken = jwtTokenProvider.generateAccessToken(user.getId(), user.getEmail());
        String rawRefreshToken = generateOpaqueToken();

        RefreshTokenEntity entity = new RefreshTokenEntity();
        entity.setUserId(user.getId());
        entity.setDeviceId(deviceId);
        entity.setTokenFamilyId(familyId);
        entity.setTokenHash(sha256Hex(rawRefreshToken));
        entity.setExpiresAt(clock.instant().plus(jwtProperties.refreshTokenTtlDays(), ChronoUnit.DAYS));
        refreshTokenRepository.save(entity);

        return new AuthResponse(
                accessToken,
                rawRefreshToken,
                jwtTokenProvider.getAccessTokenTtlSeconds(),
                mapper.toUserProfile(user)
        );
    }

    private static String generateOpaqueToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
