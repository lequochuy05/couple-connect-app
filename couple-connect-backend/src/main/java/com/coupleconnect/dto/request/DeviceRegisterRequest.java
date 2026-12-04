package com.coupleconnect.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DeviceRegisterRequest(
        @NotBlank @Size(max = 128) String installationId,
        @Size(max = 100) String deviceName,
        @Size(max = 60) String manufacturer,
        @Size(max = 80) String model,
        @Min(26) int androidSdk,
        @Size(max = 32) String appVersion,
        @Size(max = 512) String fcmToken
) {
}
