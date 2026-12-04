package com.coupleconnect.service;

import com.coupleconnect.common.TimezoneUtil;
import com.coupleconnect.dto.request.SleepScheduleDto;
import com.coupleconnect.entity.SleepScheduleEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.mapper.DomainDtoMapper;
import com.coupleconnect.repository.SleepScheduleRepository;
import java.time.LocalTime;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class SleepScheduleService {

    private final SleepScheduleRepository sleepScheduleRepository;
    private final UserService userService;
    private final DomainDtoMapper mapper;

    public SleepScheduleService(
            SleepScheduleRepository sleepScheduleRepository,
            UserService userService,
            DomainDtoMapper mapper
    ) {
        this.sleepScheduleRepository = sleepScheduleRepository;
        this.userService = userService;
        this.mapper = mapper;
    }
    public SleepScheduleDto getSleepSchedule(UUID userId) {
        UserEntity user = userService.requireActiveUser(userId);
        return sleepScheduleRepository.findByUserId(userId)
                .map(mapper::toSleepScheduleDto)
                .orElseGet(() -> new SleepScheduleDto("23:00", "07:00", user.getTimezone(), true, 15));
    }
    public SleepScheduleDto upsertSleepSchedule(UUID userId, SleepScheduleDto request) {
        SleepScheduleEntity entity = sleepScheduleRepository.findByUserId(userId)
                .orElseGet(SleepScheduleEntity::new);
        entity.setUserId(userId);
        entity.setExpectedBedtime(LocalTime.parse(request.expectedBedtime()));
        entity.setExpectedWakeTime(LocalTime.parse(request.expectedWakeTime()));
        entity.setTimezone(TimezoneUtil.safeZone(request.timezone()).getId());
        entity.setBedtimeReminderEnabled(request.bedtimeReminderEnabled() == null || request.bedtimeReminderEnabled());
        entity.setReminderMinutesBefore(request.reminderMinutesBefore() != null ? request.reminderMinutesBefore() : 15);
        return mapper.toSleepScheduleDto(sleepScheduleRepository.save(entity));
    }
}
