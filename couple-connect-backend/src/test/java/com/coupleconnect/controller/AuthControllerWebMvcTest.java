package com.coupleconnect.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.coupleconnect.config.SecurityConfig;
import com.coupleconnect.dto.request.LoginRequest;
import com.coupleconnect.dto.response.AuthResponse;
import com.coupleconnect.dto.response.UserProfileResponse;
import com.coupleconnect.exception.GlobalExceptionHandler;
import com.coupleconnect.repository.UserRepository;
import com.coupleconnect.security.AuthRateLimitFilter;
import com.coupleconnect.security.JwtAuthenticationFilter;
import com.coupleconnect.security.JwtTokenProvider;
import com.coupleconnect.service.AuthService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = AuthController.class)
@Import({
        SecurityConfig.class,
        GlobalExceptionHandler.class,
        AuthRateLimitFilter.class,
        JwtAuthenticationFilter.class
})
class AuthControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private AuthService authService;

    @MockitoBean
    private JwtTokenProvider jwtTokenProvider;

    @MockitoBean
    private UserRepository userRepository;

    @Test
    void registerRejectsInvalidEmailAndShortPasswordWithProblemDetail() throws Exception {
        String invalidBody = """
                {
                  "email": "not-an-email",
                  "password": "123",
                  "displayName": "A",
                  "timezone": ""
                }
                """;

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidBody))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.email").exists())
                .andExpect(jsonPath("$.fieldErrors.password").exists());
    }

    @Test
    void loginReturnsTokensWhenPayloadValid() throws Exception {
        UUID userId = UUID.randomUUID();
        AuthResponse response = new AuthResponse(
                "access-jwt",
                "refresh-opaque",
                900,
                new UserProfileResponse(userId, "a@example.com", "Alice", null, "Asia/Ho_Chi_Minh")
        );
        when(authService.login(any(LoginRequest.class))).thenReturn(response);

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("a@example.com", "Password123!", "dev-1"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").value("access-jwt"))
                .andExpect(jsonPath("$.refreshToken").value("refresh-opaque"))
                .andExpect(jsonPath("$.user.email").value("a@example.com"));
    }

    @Test
    void logoutRequiresAuthentication() throws Exception {
        mockMvc.perform(post("/api/v1/auth/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"rt-1\"}"))
                .andExpect(status().isUnauthorized());
    }
}
