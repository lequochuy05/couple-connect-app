package com.coupleconnect.controller;

import com.coupleconnect.dto.request.LocationBatchRequest;
import com.coupleconnect.dto.response.BatchSyncAckResponse;
import com.coupleconnect.dto.response.LatestLocationsResponse;
import com.coupleconnect.dto.response.LocationHistoryResponse;
import com.coupleconnect.security.UserPrincipal;
import com.coupleconnect.service.LocationService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/locations")
public class LocationController {

    private final LocationService locationService;

    public LocationController(LocationService locationService) {
        this.locationService = locationService;
    }

    @PostMapping
    public ResponseEntity<BatchSyncAckResponse> ingestBatch(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody LocationBatchRequest request
    ) {
        return ResponseEntity.accepted().body(locationService.ingestBatch(principal.getUserId(), request));
    }

    @GetMapping("/latest")
    public ResponseEntity<LatestLocationsResponse> getLatestLocations(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(locationService.getLatestLocations(principal.getUserId()));
    }

    @GetMapping("/history")
    public ResponseEntity<LocationHistoryResponse> getHistory(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "partner") String target,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        LocalDate resolvedDate = date != null ? date : LocalDate.now();
        return ResponseEntity.ok(locationService.getHistory(principal.getUserId(), target, resolvedDate));
    }
}
