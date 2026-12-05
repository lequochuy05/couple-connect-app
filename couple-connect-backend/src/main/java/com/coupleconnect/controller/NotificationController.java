package com.coupleconnect.controller;

import com.coupleconnect.dto.request.BedtimeNudgeRequest;
import com.coupleconnect.dto.request.LovePingRequest;
import com.coupleconnect.dto.request.NotificationPreferencesDto;
import com.coupleconnect.dto.response.NotificationPageResponse;
import com.coupleconnect.dto.response.NotificationResponse;
import com.coupleconnect.security.UserPrincipal;
import com.coupleconnect.service.NotificationService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping
    public ResponseEntity<NotificationPageResponse> listNotifications(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(notificationService.listNotifications(principal.getUserId(), page, size));
    }

    @PatchMapping("/{notificationId}/read")
    public ResponseEntity<Void> markAsRead(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID notificationId
    ) {
        notificationService.markAsRead(principal.getUserId(), notificationId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/preferences")
    public ResponseEntity<NotificationPreferencesDto> getPreferences(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(notificationService.getPreferences(principal.getUserId()));
    }

    @PutMapping("/preferences")
    public ResponseEntity<NotificationPreferencesDto> updatePreferences(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody NotificationPreferencesDto request
    ) {
        return ResponseEntity.ok(notificationService.updatePreferences(principal.getUserId(), request));
    }

    @PostMapping("/bedtime-nudge")
    public ResponseEntity<NotificationResponse> sendBedtimeNudge(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody(required = false) BedtimeNudgeRequest request
    ) {
        String customMessage = request != null ? request.message() : null;
        return ResponseEntity.ok(notificationService.sendBedtimeNudge(principal.getUserId(), customMessage));
    }

    @PostMapping("/wakeup-call")
    public ResponseEntity<NotificationResponse> sendWakeUpCall(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody(required = false) BedtimeNudgeRequest request
    ) {
        String customMessage = request != null ? request.message() : null;
        return ResponseEntity.ok(notificationService.sendWakeUpCall(principal.getUserId(), customMessage));
    }

    @PostMapping("/love-ping")
    public ResponseEntity<NotificationResponse> sendLovePing(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody(required = false) LovePingRequest request
    ) {
        String customMessage = request != null ? request.message() : null;
        return ResponseEntity.ok(notificationService.sendLovePing(principal.getUserId(), customMessage));
    }
}
