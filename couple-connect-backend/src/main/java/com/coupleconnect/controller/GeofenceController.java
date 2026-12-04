package com.coupleconnect.controller;

import com.coupleconnect.dto.request.CreateGeofenceRequest;
import com.coupleconnect.dto.request.GeofenceEventRequest;
import com.coupleconnect.dto.response.GeofenceResponse;
import com.coupleconnect.security.UserPrincipal;
import com.coupleconnect.service.GeofenceService;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/geofences")
public class GeofenceController {

    private final GeofenceService geofenceService;

    public GeofenceController(GeofenceService geofenceService) {
        this.geofenceService = geofenceService;
    }

    @GetMapping
    public ResponseEntity<List<GeofenceResponse>> listGeofences(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(geofenceService.listGeofences(principal.getUserId()));
    }

    @PostMapping
    public ResponseEntity<GeofenceResponse> createGeofence(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CreateGeofenceRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(geofenceService.createGeofence(principal.getUserId(), request));
    }

    @DeleteMapping("/{geofenceId}")
    public ResponseEntity<Void> deleteGeofence(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID geofenceId
    ) {
        geofenceService.deleteGeofence(principal.getUserId(), geofenceId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{geofenceId}/events")
    public ResponseEntity<Void> recordEvent(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID geofenceId,
            @Valid @RequestBody GeofenceEventRequest request
    ) {
        geofenceService.recordEvent(principal.getUserId(), geofenceId, request);
        return ResponseEntity.accepted().build();
    }
}
