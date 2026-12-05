package com.coupleconnect.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record UpdateWheelOptionsRequest(
        @Size(max = 80, message = "Tiêu đề tối đa 80 ký tự")
        String title,
        @NotNull
        @Size(min = 2, max = 12, message = "Vòng quay cần từ 2 đến 12 lựa chọn")
        List<@NotBlank @Size(max = 40) String> options
) {
}
