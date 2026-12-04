package com.coupleconnect.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

public record ScreenTimeSyncRequest(
        @NotEmpty @Size(max = 14) List<@Valid DailyScreenTimeSyncItem> days
) {
}
