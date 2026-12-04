package com.coupleconnect.service;

import com.coupleconnect.common.TelemetryStatus;
import com.coupleconnect.dto.response.CoupleActivityComparisonResponse;
import com.coupleconnect.dto.response.FactualNighttimeSummaryResponse;
import com.coupleconnect.dto.response.NighttimeReportResponse;
import com.coupleconnect.entity.ActivitySummaryEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.ActivitySummaryRepository;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class ActivityService {

    private final ActivitySummaryRepository activitySummaryRepository;
    private final UserService userService;
    private final CoupleAuthorizationService authorizationService;
    private final DomainDtoMapper mapper;
    private final Clock clock;

    public ActivityService(
            ActivitySummaryRepository activitySummaryRepository,
            UserService userService,
            CoupleAuthorizationService authorizationService,
            DomainDtoMapper mapper,
            Clock clock
    ) {
        this.activitySummaryRepository = activitySummaryRepository;
        this.userService = userService;
        this.authorizationService = authorizationService;
        this.mapper = mapper;
        this.clock = clock;
    }

    public CoupleActivityComparisonResponse getDailyActivity(UUID userId, LocalDate date) {
        FactualNighttimeSummaryResponse self = getSingleUserSummary(userId, date, false);
        FactualNighttimeSummaryResponse partner = getPartnerSummary(userId, date);
        return new CoupleActivityComparisonResponse(self, partner);
    }

    public NighttimeReportResponse getNighttimeReport(UUID userId, LocalDate endDate, int days) {
        int clampedDays = Math.min(Math.max(days, 1), 30);
        LocalDate end = endDate != null ? endDate : LocalDate.now(clock);
        LocalDate start = end.minusDays(clampedDays - 1L);

        List<FactualNighttimeSummaryResponse> selfDays = getSeries(userId, start, end, false);
        List<FactualNighttimeSummaryResponse> partnerDays = List.of();

        var pairOpt = authorizationService.findActivePair(userId);
        if (pairOpt.isPresent()) {
            UUID partnerId = pairOpt.get().partnerOf(userId);
            if (authorizationService.canReadPartnerScreenTime(partnerId)) {
                boolean hideAppNames = authorizationService.isPartnerHidingNighttimeAppNames(partnerId);
                partnerDays = getSeries(partnerId, start, end, hideAppNames);
            }
        }

        return new NighttimeReportResponse(selfDays, partnerDays);
    }

    private FactualNighttimeSummaryResponse getPartnerSummary(UUID requesterId, LocalDate date) {
        var pairOpt = authorizationService.findActivePair(requesterId);
        if (pairOpt.isEmpty()) {
            return mapper.disabledNighttimeSummary(date, "UTC", TelemetryStatus.SHARING_DISABLED);
        }
        UUID partnerId = pairOpt.get().partnerOf(requesterId);
        if (!authorizationService.canReadPartnerScreenTime(partnerId)) {
            UserEntity partner = userService.requireActiveUser(partnerId);
            return mapper.disabledNighttimeSummary(date, partner.getTimezone(), TelemetryStatus.SHARING_DISABLED);
        }
        boolean hideAppNames = authorizationService.isPartnerHidingNighttimeAppNames(partnerId);
        return getSingleUserSummary(partnerId, date, hideAppNames);
    }

    private FactualNighttimeSummaryResponse getSingleUserSummary(UUID userId, LocalDate date, boolean hideAppNames) {
        UserEntity user = userService.requireActiveUser(userId);
        return activitySummaryRepository.findByUserIdAndLocalDate(userId, date)
                .map(summary -> mapper.toNighttimeSummary(summary, hideAppNames))
                .orElseGet(() -> mapper.disabledNighttimeSummary(date, user.getTimezone(), TelemetryStatus.NO_RECORDED_USAGE));
    }

    private List<FactualNighttimeSummaryResponse> getSeries(
            UUID userId, LocalDate start, LocalDate end, boolean hideAppNames
    ) {
        UserEntity user = userService.requireActiveUser(userId);
        Map<LocalDate, ActivitySummaryEntity> map = activitySummaryRepository
                .findByUserIdAndLocalDateBetweenOrderByLocalDateDesc(userId, start, end)
                .stream()
                .collect(Collectors.toMap(ActivitySummaryEntity::getLocalDate, Function.identity(), (a, b) -> a));

        List<FactualNighttimeSummaryResponse> list = new ArrayList<>();
        for (LocalDate d = end; !d.isBefore(start); d = d.minusDays(1)) {
            ActivitySummaryEntity s = map.get(d);
            list.add(s != null
                    ? mapper.toNighttimeSummary(s, hideAppNames)
                    : mapper.disabledNighttimeSummary(d, user.getTimezone(), TelemetryStatus.NO_RECORDED_USAGE));
        }
        return list;
    }
}
