package com.coupleconnect.service;

import com.coupleconnect.common.AccountStatus;
import com.coupleconnect.common.TimezoneUtil;
import com.coupleconnect.dto.request.ChangePasswordRequest;
import com.coupleconnect.dto.request.UpdateProfileRequest;
import com.coupleconnect.dto.response.UserProfileResponse;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.exception.ResourceNotFoundException;
import com.coupleconnect.exception.UnauthorizedException;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.UserRepository;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthService authService;
    private final DomainDtoMapper mapper;

    public UserService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            AuthService authService,
            DomainDtoMapper mapper
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.authService = authService;
        this.mapper = mapper;
    }
    public UserEntity requireActiveUser(UUID userId) {
        return userRepository.findByIdAndAccountStatus(userId, AccountStatus.ACTIVE)
                .orElseThrow(() -> new ResourceNotFoundException("USER_NOT_FOUND", "User account not found"));
    }
    public UserProfileResponse getProfile(UUID userId) {
        return mapper.toUserProfile(requireActiveUser(userId));
    }
    public UserProfileResponse updateProfile(UUID userId, UpdateProfileRequest request) {
        UserEntity user = requireActiveUser(userId);
        user.setDisplayName(request.displayName().trim());
        user.setAvatarKey(request.avatarKey());
        user.setTimezone(TimezoneUtil.safeZone(request.timezone()).getId());
        return mapper.toUserProfile(userRepository.save(user));
    }
    public void changePassword(UUID userId, ChangePasswordRequest request) {
        UserEntity user = requireActiveUser(userId);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new UnauthorizedException("INVALID_PASSWORD", "Current password is incorrect");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        authService.revokeAllForUser(userId, "PASSWORD_CHANGED");
    }
}
