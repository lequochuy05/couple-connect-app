package com.coupleconnect.controller;

import com.coupleconnect.dto.request.SleepScheduleDto;
import com.coupleconnect.dto.response.CoupleActivityComparisonResponse;
import com.coupleconnect.dto.response.NighttimeReportResponse;
import com.coupleconnect.security.UserPrincipal;
import com.coupleconnect.service.ActivityService;
import com.coupleconnect.service.SleepScheduleService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/activity")
public class ActivityController {

    private final SleepScheduleService sleepScheduleService;
    private final ActivityService activityService;

    public ActivityController(SleepScheduleService sleepScheduleService, ActivityService activityService) {
        this.sleepScheduleService = sleepScheduleService;
        this.activityService = activityService;
    }

    @GetMapping("/sleep-schedule")
    public ResponseEntity<SleepScheduleDto> getSleepSchedule(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(sleepScheduleService.getSleepSchedule(principal.getUserId()));
    }

    @PutMapping("/sleep-schedule")
    public ResponseEntity<SleepScheduleDto> upsertSleepSchedule(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody SleepScheduleDto request
    ) {
        return ResponseEntity.ok(sleepScheduleService.upsertSleepSchedule(principal.getUserId(), request));
    }

    @GetMapping("/daily")
    public ResponseEntity<CoupleActivityComparisonResponse> getDailyActivity(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        LocalDate resolvedDate = date != null ? date : LocalDate.now();
        return ResponseEntity.ok(activityService.getDailyActivity(principal.getUserId(), resolvedDate));
    }

    @GetMapping("/nighttime")
    public ResponseEntity<NighttimeReportResponse> getNighttimeReport(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(defaultValue = "7") int days
    ) {
        return ResponseEntity.ok(activityService.getNighttimeReport(principal.getUserId(), endDate, days));
    }
}
