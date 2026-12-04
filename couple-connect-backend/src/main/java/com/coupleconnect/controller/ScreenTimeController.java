package com.coupleconnect.controller;

import com.coupleconnect.dto.request.ScreenTimeSyncRequest;
import com.coupleconnect.dto.response.AppUsageResponse;
import com.coupleconnect.dto.response.BatchSyncAckResponse;
import com.coupleconnect.dto.response.DailyScreenTimeResponse;
import com.coupleconnect.dto.response.PeriodScreenTimeResponse;
import com.coupleconnect.security.UserPrincipal;
import com.coupleconnect.service.ScreenTimeService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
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
@RequestMapping("/api/v1/screen-time")
public class ScreenTimeController {

    private final ScreenTimeService screenTimeService;

    public ScreenTimeController(ScreenTimeService screenTimeService) {
        this.screenTimeService = screenTimeService;
    }

    @PostMapping("/sync")
    public ResponseEntity<BatchSyncAckResponse> syncScreenTime(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ScreenTimeSyncRequest request
    ) {
        return ResponseEntity.ok(screenTimeService.syncScreenTime(principal.getUserId(), request));
    }

    @GetMapping("/daily")
    public ResponseEntity<DailyScreenTimeResponse> getDailyScreenTime(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        LocalDate resolvedDate = date != null ? date : LocalDate.now();
        return ResponseEntity.ok(screenTimeService.getDailyScreenTime(principal.getUserId(), resolvedDate));
    }

    @GetMapping("/weekly")
    public ResponseEntity<PeriodScreenTimeResponse> getPeriodScreenTime(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(defaultValue = "WEEKLY") String range
    ) {
        return ResponseEntity.ok(screenTimeService.getPeriodScreenTime(principal.getUserId(), endDate, range));
    }

    @GetMapping("/applications")
    public ResponseEntity<List<AppUsageResponse>> getApplications(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "SELF") String target,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        LocalDate resolvedDate = date != null ? date : LocalDate.now();
        return ResponseEntity.ok(screenTimeService.getApplications(principal.getUserId(), target, resolvedDate));
    }
}
