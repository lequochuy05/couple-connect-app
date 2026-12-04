package com.coupleconnect.dto.response;

import java.util.List;

public record NotificationPageResponse(
        List<NotificationResponse> items,
        long totalElements,
        long unreadCount
) {
}
