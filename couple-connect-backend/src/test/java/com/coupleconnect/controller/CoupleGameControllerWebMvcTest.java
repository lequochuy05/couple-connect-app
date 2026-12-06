package com.coupleconnect.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.coupleconnect.config.SecurityConfig;
import com.coupleconnect.dto.request.CaroMoveRequest;
import com.coupleconnect.dto.response.CaroGameResponse;
import com.coupleconnect.dto.response.DecisionWheelResponse;
import com.coupleconnect.exception.GlobalExceptionHandler;
import com.coupleconnect.repository.UserRepository;
import com.coupleconnect.security.AuthRateLimitFilter;
import com.coupleconnect.security.JwtAuthenticationFilter;
import com.coupleconnect.security.JwtTokenProvider;
import com.coupleconnect.security.UserPrincipal;
import com.coupleconnect.service.CoupleGameService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = CoupleGameController.class)
@Import({
        SecurityConfig.class,
        GlobalExceptionHandler.class,
        AuthRateLimitFilter.class,
        JwtAuthenticationFilter.class
})
class CoupleGameControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private CoupleGameService gameService;

    @MockitoBean
    private JwtTokenProvider jwtTokenProvider;

    @MockitoBean
    private UserRepository userRepository;

    private static Authentication authFor(UUID userId) {
        UserPrincipal principal = new UserPrincipal(userId, "player@example.com", true);
        return new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
    }

    @Test
    void unauthenticatedCaroRequestReturns401() throws Exception {
        mockMvc.perform(get("/api/v1/games/caro"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void caroMoveRejectsOutOfBoundsCoordinatesWith400() throws Exception {
        UUID userId = UUID.randomUUID();
        mockMvc.perform(post("/api/v1/games/caro/move")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"row\":99,\"col\":7}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.row").exists());
    }

    @Test
    void wheelUpdateRejectsFewerThanTwoOptions() throws Exception {
        UUID userId = UUID.randomUUID();
        mockMvc.perform(put("/api/v1/games/wheel")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Eat\",\"options\":[\"Pho\"]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.options").exists());
    }

    @Test
    void validCaroMoveAndWheelSpinReturnExpectedDtos() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID partnerId = UUID.randomUUID();
        UUID pairId = UUID.randomUUID();

        CaroGameResponse caroResponse = new CaroGameResponse(
                pairId,
                15,
                userId,
                partnerId,
                partnerId,
                "PLAYING",
                null,
                Collections.nCopies(225, ""),
                7,
                7,
                List.of(),
                1,
                Map.of(userId.toString(), 0, partnerId.toString(), 0),
                0,
                Instant.now()
        );
        when(gameService.makeCaroMove(eq(userId), any(CaroMoveRequest.class))).thenReturn(caroResponse);

        mockMvc.perform(post("/api/v1/games/caro/move")
                        .with(authentication(authFor(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CaroMoveRequest(7, 7))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lastMoveRow").value(7))
                .andExpect(jsonPath("$.lastMoveCol").value(7))
                .andExpect(jsonPath("$.status").value("PLAYING"));

        DecisionWheelResponse wheelResponse = new DecisionWheelResponse(
                pairId,
                "Hôm nay ăn gì?",
                List.of("Bún bò", "Trà sữa"),
                "spin-1",
                1,
                "Trà sữa",
                userId,
                Instant.now()
        );
        when(gameService.spinWheel(userId)).thenReturn(wheelResponse);

        mockMvc.perform(post("/api/v1/games/wheel/spin")
                        .with(authentication(authFor(userId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lastWinningIndex").value(1))
                .andExpect(jsonPath("$.lastWinningOption").value("Trà sữa"));
    }
}
