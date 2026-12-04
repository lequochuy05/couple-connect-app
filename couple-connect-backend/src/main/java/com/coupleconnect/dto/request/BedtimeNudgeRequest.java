package com.coupleconnect.dto.request;

import jakarta.validation.constraints.Size;

public record BedtimeNudgeRequest(
        @Size(max = 200, message = "Lời nhắc tối đa 200 ký tự")
        String message
) {
}
