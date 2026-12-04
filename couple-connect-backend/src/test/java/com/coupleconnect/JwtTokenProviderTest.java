package com.coupleconnect;

import static org.assertj.core.api.Assertions.assertThat;

import com.coupleconnect.security.JwtProperties;
import com.coupleconnect.security.JwtTokenProvider;
import io.jsonwebtoken.Claims;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class JwtTokenProviderTest {

    @Test
    void generatesAndValidatesJwtAccessToken() {
        Clock fixedClock = Clock.fixed(Instant.now(), ZoneOffset.UTC);
        JwtProperties props = new JwtProperties(
                "unit-test-secret-key-with-more-than-64-characters-for-hs256-signing",
                900,
                30
        );
        JwtTokenProvider provider = new JwtTokenProvider(props, fixedClock);
        UUID userId = UUID.randomUUID();

        String token = provider.generateAccessToken(userId, "user@example.com");
        Claims claims = provider.parseAndValidate(token);

        assertThat(provider.extractUserId(claims)).isEqualTo(userId);
        assertThat(claims.get("email", String.class)).isEqualTo("user@example.com");
    }
}
