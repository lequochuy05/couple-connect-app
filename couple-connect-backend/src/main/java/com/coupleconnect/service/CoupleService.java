package com.coupleconnect.service;

import com.coupleconnect.common.CoupleStatus;
import com.coupleconnect.common.InvitationStatus;
import com.coupleconnect.common.TimezoneUtil;
import com.coupleconnect.dto.request.AcceptInvitationRequest;
import com.coupleconnect.dto.request.CreateInvitationRequest;
import com.coupleconnect.dto.request.UpdateRelationshipAnniversaryRequest;
import com.coupleconnect.dto.response.CouplePairResponse;
import com.coupleconnect.dto.response.InvitationResponse;
import com.coupleconnect.entity.CoupleInvitationEntity;
import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.exception.BadRequestException;
import com.coupleconnect.exception.ConflictException;
import com.coupleconnect.exception.ForbiddenOperationException;
import com.coupleconnect.exception.ResourceNotFoundException;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.CoupleInvitationRepository;
import com.coupleconnect.repository.CouplePairRepository;
import com.coupleconnect.repository.UserRepository;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class CoupleService {

    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int CODE_LENGTH = 8;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final CoupleInvitationRepository invitationRepository;
    private final CouplePairRepository couplePairRepository;
    private final UserRepository userRepository;
    private final UserService userService;
    private final CoupleAuthorizationService authorizationService;
    private final NotificationService notificationService;
    private final DomainDtoMapper mapper;
    private final Clock clock;

    public CoupleService(
            CoupleInvitationRepository invitationRepository,
            CouplePairRepository couplePairRepository,
            UserRepository userRepository,
            UserService userService,
            CoupleAuthorizationService authorizationService,
            NotificationService notificationService,
            DomainDtoMapper mapper,
            Clock clock
    ) {
        this.invitationRepository = invitationRepository;
        this.couplePairRepository = couplePairRepository;
        this.userRepository = userRepository;
        this.userService = userService;
        this.authorizationService = authorizationService;
        this.notificationService = notificationService;
        this.mapper = mapper;
        this.clock = clock;
    }
    public InvitationResponse createInvitation(UUID userId, CreateInvitationRequest request) {
        if (couplePairRepository.existsActiveCoupleForUser(userId)) {
            throw new ConflictException("ALREADY_PAIRED", "You already have an active couple connection");
        }
        UserEntity inviter = userService.requireActiveUser(userId);
        String targetEmail = (request != null && request.targetEmail() != null && !request.targetEmail().isBlank())
                ? request.targetEmail().trim().toLowerCase()
                : null;
        if (inviter.getEmail().equalsIgnoreCase(targetEmail)) {
            throw new BadRequestException("SELF_INVITE_NOT_ALLOWED", "You cannot invite yourself");
        }

        CoupleInvitationEntity inv = new CoupleInvitationEntity();
        inv.setInviterId(userId);
        inv.setInviteCode(generateUniqueCode());
        inv.setTargetEmail(targetEmail);
        inv.setStatus(InvitationStatus.PENDING);
        inv.setExpiresAt(clock.instant().plus(24, ChronoUnit.HOURS));
        inv = invitationRepository.save(inv);

        if (targetEmail != null) {
            CoupleInvitationEntity saved = inv;
            userRepository.findByEmailIgnoreCase(targetEmail).ifPresent(targetUser ->
                    notificationService.createNotification(
                            targetUser.getId(),
                            userId,
                            null,
                            "COUPLE_INVITATION",
                            "coupleEvents",
                            "Lời mời kết nối mới",
                            inviter.getDisplayName() + " đã gửi cho bạn lời mời ghép đôi trên Couple Connect.",
                            Map.of("invitationId", saved.getId().toString())
                    )
            );
        }

        return mapper.toInvitationResponse(inv, inviter.getDisplayName());
    }
    public List<InvitationResponse> listPendingInvitations(UUID userId) {
        UserEntity me = userService.requireActiveUser(userId);
        List<InvitationResponse> responses = new ArrayList<>();

        for (CoupleInvitationEntity sent : invitationRepository.findByInviterIdAndStatus(userId, InvitationStatus.PENDING)) {
            responses.add(mapper.toInvitationResponse(sent, me.getDisplayName()));
        }
        for (CoupleInvitationEntity received : invitationRepository.findByTargetEmailIgnoreCaseAndStatus(me.getEmail(), InvitationStatus.PENDING)) {
            String inviterName = userRepository.findById(received.getInviterId())
                    .map(UserEntity::getDisplayName)
                    .orElse("Partner");
            responses.add(mapper.toInvitationResponse(received, inviterName));
        }
        return responses;
    }
    public CouplePairResponse acceptInvitation(UUID userId, AcceptInvitationRequest request) {
        if (couplePairRepository.existsActiveCoupleForUser(userId)) {
            throw new ConflictException("ALREADY_PAIRED", "You already have an active couple connection");
        }

        String normalizedCode = request.inviteCode().trim().replace("-", "").toUpperCase();
        CoupleInvitationEntity inv = invitationRepository.findByInviteCode(normalizedCode)
                .orElseThrow(() -> new ResourceNotFoundException("INVITATION_NOT_FOUND", "Invitation code not found"));

        Instant now = clock.instant();
        if (inv.getStatus() != InvitationStatus.PENDING) {
            throw new ConflictException("INVITATION_NOT_PENDING", "Invitation has already been used or closed");
        }
        if (inv.getExpiresAt().isBefore(now)) {
            inv.setStatus(InvitationStatus.EXPIRED);
            invitationRepository.save(inv);
            throw new BadRequestException("INVITATION_EXPIRED", "Invitation code has expired");
        }
        if (inv.getInviterId().equals(userId)) {
            throw new BadRequestException("SELF_ACCEPT_NOT_ALLOWED", "You cannot accept your own invitation");
        }
        UserEntity accepter = userService.requireActiveUser(userId);
        if (inv.getTargetEmail() != null && !inv.getTargetEmail().equalsIgnoreCase(accepter.getEmail())) {
            throw new ForbiddenOperationException("INVITATION_EMAIL_MISMATCH", "This invitation belongs to another email");
        }
        if (couplePairRepository.existsActiveCoupleForUser(inv.getInviterId())) {
            throw new ConflictException("INVITER_ALREADY_PAIRED", "Inviter already has an active couple connection");
        }

        UUID userA = inv.getInviterId().compareTo(userId) < 0 ? inv.getInviterId() : userId;
        UUID userB = inv.getInviterId().compareTo(userId) < 0 ? userId : inv.getInviterId();

        CouplePairEntity pair = new CouplePairEntity();
        pair.setUserAId(userA);
        pair.setUserBId(userB);
        pair.setInitiatedBy(inv.getInviterId());
        pair.setStatus(CoupleStatus.ACTIVE);
        pair.setPairedAt(now);
        pair = couplePairRepository.save(pair);

        inv.setStatus(InvitationStatus.ACCEPTED);
        inv.setAcceptedBy(userId);
        inv.setRespondedAt(now);
        invitationRepository.save(inv);

        notificationService.createNotification(
                inv.getInviterId(),
                userId,
                pair.getId(),
                "COUPLE_ACCEPTED",
                "coupleEvents",
                "Kết nối đôi thành công",
                accepter.getDisplayName() + " đã chấp nhận lời mời ghép đôi của bạn.",
                Map.of("pairId", pair.getId().toString())
        );

        return buildPairResponse(pair, userId);
    }
    public void rejectInvitation(UUID userId, UUID invitationId) {
        UserEntity user = userService.requireActiveUser(userId);
        CoupleInvitationEntity inv = invitationRepository.findById(invitationId)
                .orElseThrow(() -> new ResourceNotFoundException("INVITATION_NOT_FOUND", "Invitation not found"));
        if (inv.getInviterId().equals(userId)) {
            inv.setStatus(InvitationStatus.CANCELLED);
        } else if (inv.getTargetEmail() != null && inv.getTargetEmail().equalsIgnoreCase(user.getEmail())) {
            inv.setStatus(InvitationStatus.REJECTED);
        } else {
            throw new ForbiddenOperationException("FORBIDDEN", "Not allowed to reject this invitation");
        }
        inv.setRespondedAt(clock.instant());
        invitationRepository.save(inv);
    }
    public CouplePairResponse getMyCouple(UUID userId) {
        CouplePairEntity pair = authorizationService.requireActivePair(userId);
        return buildPairResponse(pair, userId);
    }

    public CouplePairResponse updateRelationshipAnniversary(
            UUID userId,
            UpdateRelationshipAnniversaryRequest request
    ) {
        CouplePairEntity pair = authorizationService.requireActivePair(userId);
        UserEntity actor = userService.requireActiveUser(userId);
        LocalDate todayLocal = LocalDate.now(clock.withZone(TimezoneUtil.safeZone(actor.getTimezone())));
        LocalDate candidate = request.relationshipStartedAt();
        if (candidate.isAfter(todayLocal)) {
            throw new BadRequestException("INVALID_DATE", "Ngày bắt đầu yêu không thể nằm ở tương lai");
        }
        pair.setRelationshipStartedAt(candidate);
        pair = couplePairRepository.save(pair);

        UUID partnerId = pair.partnerOf(userId);
        String formattedDate = candidate.format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
        notificationService.createNotification(
                partnerId,
                userId,
                pair.getId(),
                "COUPLE_ANNIVERSARY_UPDATED",
                "coupleEvents",
                "Đã cập nhật ngày kỷ niệm \uD83D\uDC95",
                actor.getDisplayName() + " đã đặt ngày bắt đầu yêu là " + formattedDate + ".",
                Map.of("relationshipStartedAt", candidate.toString())
        );

        return buildPairResponse(pair, userId);
    }
    public void disconnectMyCouple(UUID userId) {
        CouplePairEntity pair = authorizationService.requireActivePair(userId);
        UUID partnerId = pair.partnerOf(userId);
        UserEntity actor = userService.requireActiveUser(userId);

        pair.setStatus(CoupleStatus.DISCONNECTED);
        pair.setDisconnectedAt(clock.instant());
        pair.setDisconnectedBy(userId);
        couplePairRepository.save(pair);

        notificationService.createNotification(
                partnerId,
                userId,
                pair.getId(),
                "COUPLE_DISCONNECTED",
                "coupleEvents",
                "Kết nối đôi đã ngắt",
                actor.getDisplayName() + " đã ngắt kết nối cặp đôi. Quyền truy cập dữ liệu đã được thu hồi.",
                Map.of("pairId", pair.getId().toString())
        );
    }

    private CouplePairResponse buildPairResponse(CouplePairEntity pair, UUID selfId) {
        UUID partnerId = pair.partnerOf(selfId);
        UserEntity partner = userService.requireActiveUser(partnerId);
        var selfPerm = authorizationService.getLatestPermissions(selfId).orElse(null);
        var partnerPerm = authorizationService.getLatestPermissions(partnerId).orElse(null);

        return new CouplePairResponse(
                pair.getId(),
                pair.getStatus(),
                pair.getPairedAt(),
                pair.getRelationshipStartedAt(),
                mapper.toUserProfile(partner),
                mapper.toSharingStatusSummary(selfPerm),
                mapper.toSharingStatusSummary(partnerPerm)
        );
    }

    private String generateUniqueCode() {
        for (int attempt = 0; attempt < 5; attempt++) {
            StringBuilder sb = new StringBuilder(CODE_LENGTH);
            for (int i = 0; i < CODE_LENGTH; i++) {
                sb.append(CODE_ALPHABET.charAt(SECURE_RANDOM.nextInt(CODE_ALPHABET.length())));
            }
            String candidate = sb.toString();
            if (invitationRepository.findByInviteCode(candidate).isEmpty()) {
                return candidate;
            }
        }
        throw new IllegalStateException("Failed to generate unique invite code");
    }
}
