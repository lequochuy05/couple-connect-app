package com.coupleconnect.websocket;

import com.coupleconnect.dto.response.CaroGameResponse;
import com.coupleconnect.dto.response.DecisionWheelResponse;
import com.coupleconnect.dto.response.LocationPointResponse;
import com.coupleconnect.dto.response.NotificationResponse;
import com.coupleconnect.dto.response.PartnerBatteryStatusResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@Component
public class RealtimeLocationSocketHandler extends TextWebSocketHandler {

    public static final String ATTR_USER_ID = "coupleConnectUserId";
    private static final Logger log = LoggerFactory.getLogger(RealtimeLocationSocketHandler.class);

    private final ObjectMapper objectMapper;
    private final Map<UUID, Set<WebSocketSession>> sessionsByUser = new ConcurrentHashMap<>();

    public RealtimeLocationSocketHandler(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        UUID userId = extractUserId(session);
        if (userId == null) {
            closeQuietly(session);
            return;
        }
        sessionsByUser.computeIfAbsent(userId, ignored -> ConcurrentHashMap.newKeySet()).add(session);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        removeSession(session);
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        if ("PING".equalsIgnoreCase(message.getPayload().trim())) {
            sendSafely(session, "PONG");
        }
    }

    @Override
    public void handleTransportError(WebSocketSession session, Throwable exception) {
        removeSession(session);
    }

    public void pushPartnerLocation(UUID recipientUserId, LocationPointResponse point) {
        pushEvent(recipientUserId, "PARTNER_LOCATION_UPDATE", "location", point);
    }

    public void pushPartnerNotification(UUID recipientUserId, NotificationResponse notification) {
        pushEvent(recipientUserId, "PARTNER_NOTIFICATION", "notification", notification);
    }

    public void pushPartnerBattery(UUID recipientUserId, PartnerBatteryStatusResponse battery) {
        pushEvent(recipientUserId, "PARTNER_BATTERY_UPDATE", "battery", battery);
    }

    public void pushCaroGameUpdate(UUID recipientUserId, CaroGameResponse game) {
        pushEvent(recipientUserId, "CARO_GAME_UPDATE", "game", game);
    }

    public void pushDecisionWheelUpdate(UUID recipientUserId, DecisionWheelResponse wheel) {
        pushEvent(recipientUserId, "DECISION_WHEEL_UPDATE", "wheel", wheel);
    }

    public boolean pushSyncTelemetryRequest(UUID recipientUserId, String reason) {
        if (recipientUserId == null) {
            return false;
        }
        Set<WebSocketSession> userSessions = sessionsByUser.get(recipientUserId);
        if (userSessions == null || userSessions.isEmpty()) {
            return false;
        }
        String safeReason = (reason != null && !reason.isBlank()) ? reason.trim() : "partner_refresh";
        return pushEvent(recipientUserId, "SYNC_TELEMETRY_REQUEST", "request", Map.of(
                "reason", safeReason,
                "requestedAt", Instant.now().toString()
        ));
    }

    private boolean pushEvent(UUID recipientUserId, String eventType, String payloadKey, Object payloadValue) {
        if (recipientUserId == null || payloadValue == null) {
            return false;
        }
        Set<WebSocketSession> userSessions = sessionsByUser.get(recipientUserId);
        if (userSessions == null || userSessions.isEmpty()) {
            return false;
        }

        String jsonPayload;
        try {
            jsonPayload = objectMapper.writeValueAsString(Map.of(
                    "type", eventType,
                    payloadKey, payloadValue
            ));
        } catch (Exception ex) {
            log.warn("Failed to serialize realtime event type={}", eventType, ex);
            return false;
        }

        boolean sentAny = false;
        for (WebSocketSession session : userSessions) {
            if (!session.isOpen()) {
                userSessions.remove(session);
                continue;
            }
            if (sendSafely(session, jsonPayload)) {
                sentAny = true;
            }
        }
        return sentAny;
    }

    private boolean sendSafely(WebSocketSession session, String text) {
        synchronized (session) {
            if (!session.isOpen()) {
                removeSession(session);
                return false;
            }
            try {
                session.sendMessage(new TextMessage(text));
                return true;
            } catch (IOException ex) {
                log.debug("Closing stale WebSocket session {}", session.getId(), ex);
                removeSession(session);
                return false;
            }
        }
    }

    private UUID extractUserId(WebSocketSession session) {
        Object attr = session.getAttributes().get(ATTR_USER_ID);
        return attr instanceof UUID id ? id : null;
    }

    private void removeSession(WebSocketSession session) {
        UUID userId = extractUserId(session);
        if (userId != null) {
            Set<WebSocketSession> set = sessionsByUser.get(userId);
            if (set != null) {
                set.remove(session);
                if (set.isEmpty()) {
                    sessionsByUser.remove(userId, set);
                }
            }
        }
    }

    private void closeQuietly(WebSocketSession session) {
        try {
            if (session.isOpen()) {
                session.close(CloseStatus.POLICY_VIOLATION);
            }
        } catch (IOException ignored) {
        }
    }
}
