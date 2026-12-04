package com.coupleconnect.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

public record LocationBatchRequest(
        @NotEmpty @Size(max = 200) List<@Valid LocationSampleInput> records
) {
}
