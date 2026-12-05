package com.coupleconnect.dto.request;

import jakarta.validation.constraints.Size;

public record LovePingRequest(
        @Size(max = 200, message = "Lời nhắn tối đa 200 ký tự")
        String message
) {
}
