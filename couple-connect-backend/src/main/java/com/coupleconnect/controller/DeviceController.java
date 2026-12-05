package com.coupleconnect.controller;

import com.coupleconnect.dto.request.DeviceRegisterRequest;
import com.coupleconnect.dto.request.UpdateDeviceTelemetryRequest;
import com.coupleconnect.dto.request.UpdateFcmTokenRequest;
import com.coupleconnect.dto.response.DeviceResponse;
import com.coupleconnect.dto.response.PartnerBatteryStatusResponse;
import com.coupleconnect.security.UserPrincipal;
import com.coupleconnect.service.DeviceService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/devices")
public class DeviceController {

    private final DeviceService deviceService;

    public DeviceController(DeviceService deviceService) {
        this.deviceService = deviceService;
    }

    @PostMapping("/register")
    public ResponseEntity<DeviceResponse> registerDevice(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody DeviceRegisterRequest request
    ) {
        return ResponseEntity.ok(deviceService.registerDevice(principal.getUserId(), request));
    }

    @PutMapping("/fcm-token")
    public ResponseEntity<DeviceResponse> updateFcmToken(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody UpdateFcmTokenRequest request
    ) {
        return ResponseEntity.ok(deviceService.updateFcmToken(principal.getUserId(), request));
    }

    @DeleteMapping("/fcm-token")
    public ResponseEntity<Void> clearFcmToken(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam String installationId
    ) {
        deviceService.clearFcmToken(principal.getUserId(), installationId);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/telemetry")
    public ResponseEntity<PartnerBatteryStatusResponse> updateTelemetry(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody UpdateDeviceTelemetryRequest request
    ) {
        return ResponseEntity.ok(deviceService.updateTelemetry(principal.getUserId(), request));
    }
}
