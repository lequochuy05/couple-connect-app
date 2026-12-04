package com.coupleconnect.controller;

import com.coupleconnect.dto.request.DeleteAccountRequest;
import com.coupleconnect.dto.request.UpdatePrivacySettingsRequest;
import com.coupleconnect.dto.response.PrivacySettingsResponse;
import com.coupleconnect.security.UserPrincipal;
import com.coupleconnect.service.PrivacyService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/privacy")
public class PrivacyController {

    private final PrivacyService privacyService;

    public PrivacyController(PrivacyService privacyService) {
        this.privacyService = privacyService;
    }

    @GetMapping("/settings")
    public ResponseEntity<PrivacySettingsResponse> getSettings(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(privacyService.getSettings(principal.getUserId()));
    }

    @PutMapping("/settings")
    public ResponseEntity<PrivacySettingsResponse> updateSettings(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody UpdatePrivacySettingsRequest request
    ) {
        return ResponseEntity.ok(privacyService.updateSettings(principal.getUserId(), request));
    }

    @DeleteMapping("/account")
    public ResponseEntity<Void> deleteAccount(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody DeleteAccountRequest request
    ) {
        privacyService.deleteAccount(principal.getUserId(), request);
        return ResponseEntity.noContent().build();
    }
}
