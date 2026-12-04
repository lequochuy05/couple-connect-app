package com.coupleconnect.websocket;

import com.coupleconnect.security.JwtTokenProvider;
import io.jsonwebtoken.Claims;
import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.server.HandshakeInterceptor;
import org.springframework.web.util.UriComponentsBuilder;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private final RealtimeLocationSocketHandler locationSocketHandler;
    private final JwtTokenProvider jwtTokenProvider;

    public WebSocketConfig(
            RealtimeLocationSocketHandler locationSocketHandler,
            JwtTokenProvider jwtTokenProvider
    ) {
        this.locationSocketHandler = locationSocketHandler;
        this.jwtTokenProvider = jwtTokenProvider;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(locationSocketHandler, "/ws")
                .addInterceptors(new JwtHandshakeInterceptor(jwtTokenProvider))
                .setAllowedOriginPatterns("*");
    }

    private static final class JwtHandshakeInterceptor implements HandshakeInterceptor {

        private final JwtTokenProvider jwtTokenProvider;

        private JwtHandshakeInterceptor(JwtTokenProvider jwtTokenProvider) {
            this.jwtTokenProvider = jwtTokenProvider;
        }

        @Override
        public boolean beforeHandshake(
                ServerHttpRequest request,
                ServerHttpResponse response,
                WebSocketHandler wsHandler,
                Map<String, Object> attributes
        ) {
            String token = extractToken(request);
            if (token == null || token.isBlank()) {
                return false;
            }
            try {
                Claims claims = jwtTokenProvider.parseAndValidate(token);
                UUID userId = jwtTokenProvider.extractUserId(claims);
                attributes.put(RealtimeLocationSocketHandler.ATTR_USER_ID, userId);
                return true;
            } catch (Exception ex) {
                return false;
            }
        }

        @Override
        public void afterHandshake(
                ServerHttpRequest request,
                ServerHttpResponse response,
                WebSocketHandler wsHandler,
                Exception exception
        ) {
            // No-op
        }

        private String extractToken(ServerHttpRequest request) {
            URI uri = request.getURI();
            List<String> queryTokens = UriComponentsBuilder.fromUri(uri).build()
                    .getQueryParams()
                    .get("token");
            if (queryTokens != null && !queryTokens.isEmpty() && !queryTokens.get(0).isBlank()) {
                return queryTokens.get(0);
            }
            String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
            if (authHeader != null && authHeader.startsWith("Bearer ")) {
                return authHeader.substring(7).trim();
            }
            return null;
        }
    }
}
