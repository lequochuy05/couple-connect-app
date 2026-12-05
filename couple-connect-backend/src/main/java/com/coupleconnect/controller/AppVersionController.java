package com.coupleconnect.controller;

import com.coupleconnect.dto.response.AppVersionResponse;
import com.coupleconnect.service.AppVersionService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/app")
public class AppVersionController {

    private final AppVersionService appVersionService;

    public AppVersionController(AppVersionService appVersionService) {
        this.appVersionService = appVersionService;
    }

    @GetMapping("/version")
    public ResponseEntity<AppVersionResponse> getLatestVersion() {
        return ResponseEntity.ok(appVersionService.getLatestVersion());
    }
}
