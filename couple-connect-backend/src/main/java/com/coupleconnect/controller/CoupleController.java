package com.coupleconnect.controller;

import com.coupleconnect.dto.request.AcceptInvitationRequest;
import com.coupleconnect.dto.request.CreateInvitationRequest;
import com.coupleconnect.dto.request.UpdateRelationshipAnniversaryRequest;
import com.coupleconnect.dto.response.CouplePairResponse;
import com.coupleconnect.dto.response.InvitationResponse;
import com.coupleconnect.security.UserPrincipal;
import com.coupleconnect.service.CoupleService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/couples")
public class CoupleController {

    private final CoupleService coupleService;

    public CoupleController(CoupleService coupleService) {
        this.coupleService = coupleService;
    }

    @PostMapping("/invitations")
    public ResponseEntity<InvitationResponse> createInvitation(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody(required = false) CreateInvitationRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(coupleService.createInvitation(principal.getUserId(), request));
    }

    @GetMapping("/invitations")
    public ResponseEntity<List<InvitationResponse>> listPendingInvitations(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(coupleService.listPendingInvitations(principal.getUserId()));
    }

    @PostMapping("/invitations/accept")
    public ResponseEntity<CouplePairResponse> acceptInvitation(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody AcceptInvitationRequest request
    ) {
        return ResponseEntity.ok(coupleService.acceptInvitation(principal.getUserId(), request));
    }

    @PostMapping("/invitations/{invitationId}/reject")
    public ResponseEntity<Void> rejectInvitation(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID invitationId
    ) {
        coupleService.rejectInvitation(principal.getUserId(), invitationId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public ResponseEntity<CouplePairResponse> getMyCouple(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(coupleService.getMyCouple(principal.getUserId()));
    }

    @PutMapping("/me/anniversary")
    public ResponseEntity<CouplePairResponse> updateRelationshipAnniversary(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody UpdateRelationshipAnniversaryRequest request
    ) {
        return ResponseEntity.ok(coupleService.updateRelationshipAnniversary(principal.getUserId(), request));
    }

    @DeleteMapping("/me")
    public ResponseEntity<Void> disconnectMyCouple(@AuthenticationPrincipal UserPrincipal principal) {
        coupleService.disconnectMyCouple(principal.getUserId());
        return ResponseEntity.noContent().build();
    }
}
