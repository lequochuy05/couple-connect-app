package com.coupleconnect.controller;

import com.coupleconnect.dto.request.CaroMoveRequest;
import com.coupleconnect.dto.request.UpdateWheelOptionsRequest;
import com.coupleconnect.dto.response.CaroGameResponse;
import com.coupleconnect.dto.response.DecisionWheelResponse;
import com.coupleconnect.security.UserPrincipal;
import com.coupleconnect.service.CoupleGameService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/games")
public class CoupleGameController {

    private final CoupleGameService gameService;

    public CoupleGameController(CoupleGameService gameService) {
        this.gameService = gameService;
    }

    @GetMapping("/caro")
    public ResponseEntity<CaroGameResponse> getCaroGame(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(gameService.getOrCreateCaroGame(principal.getUserId()));
    }

    @PostMapping("/caro/move")
    public ResponseEntity<CaroGameResponse> makeCaroMove(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CaroMoveRequest request
    ) {
        return ResponseEntity.ok(gameService.makeCaroMove(principal.getUserId(), request));
    }

    @PostMapping("/caro/reset")
    public ResponseEntity<CaroGameResponse> resetCaroGame(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(gameService.resetCaroGame(principal.getUserId()));
    }

    @GetMapping("/wheel")
    public ResponseEntity<DecisionWheelResponse> getDecisionWheel(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(gameService.getOrCreateWheel(principal.getUserId()));
    }

    @PutMapping("/wheel")
    public ResponseEntity<DecisionWheelResponse> updateDecisionWheel(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody UpdateWheelOptionsRequest request
    ) {
        return ResponseEntity.ok(gameService.updateWheelOptions(principal.getUserId(), request));
    }

    @PostMapping("/wheel/spin")
    public ResponseEntity<DecisionWheelResponse> spinDecisionWheel(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(gameService.spinWheel(principal.getUserId()));
    }
}
