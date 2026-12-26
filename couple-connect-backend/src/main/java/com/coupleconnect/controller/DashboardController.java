package com.coupleconnect.controller;

import com.coupleconnect.dto.response.CoupleDashboardResponse;
import com.coupleconnect.security.UserPrincipal;
import com.coupleconnect.service.CoupleDashboardService;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/dashboard")
public class DashboardController {

    private final CoupleDashboardService coupleDashboardService;

    public DashboardController(CoupleDashboardService coupleDashboardService) {
        this.coupleDashboardService = coupleDashboardService;
    }

    @GetMapping
    public ResponseEntity<CoupleDashboardResponse> getDashboard(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(coupleDashboardService.getDashboard(principal.getUserId()));
    }

    @PostMapping("/request-partner-sync")
    public ResponseEntity<Map<String, Boolean>> requestPartnerSync(@AuthenticationPrincipal UserPrincipal principal) {
        boolean requested = coupleDashboardService.requestPartnerSync(principal.getUserId());
        return ResponseEntity.accepted().body(Map.of("requested", requested));
    }
}
