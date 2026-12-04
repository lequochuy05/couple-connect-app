package com.coupleconnect;

import static org.assertj.core.api.Assertions.assertThat;

import com.coupleconnect.common.HaversineUtil;
import org.junit.jupiter.api.Test;

class HaversineUtilTest {

    @Test
    void calculatesDistanceBetweenTwoCoordinates() {
        double meters = HaversineUtil.distanceMeters(10.7769, 106.7009, 10.7844, 106.6845);
        assertThat(meters).isBetween(1800.0, 2100.0);
    }
}
