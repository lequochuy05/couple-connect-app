package com.coupleconnect.config;

import com.coupleconnect.common.BaseAuditableEntity;
import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.DeviceEntity;
import java.time.Clock;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.index.Index;
import org.springframework.data.mongodb.core.index.IndexOperations;
import org.springframework.data.mongodb.core.index.PartialIndexFilter;
import org.springframework.data.mongodb.core.mapping.event.BeforeConvertCallback;
import org.springframework.data.mongodb.core.query.Criteria;

@Configuration
public class MongoConfig {

    private static final Logger log = LoggerFactory.getLogger(MongoConfig.class);
    private static final String LEGACY_DEVICE_USER_ACTIVE_INDEX = "idx_device_user_active";

    @Bean
    public BeforeConvertCallback<BaseAuditableEntity> auditableEntityCallback(Clock clock) {
        return (entity, collection) -> {
            Instant now = clock.instant();
            if (entity.getCreatedAt() == null) {
                entity.setCreatedAt(now);
            }
            entity.setUpdatedAt(now);
            return entity;
        };
    }

    @Bean
    public ApplicationRunner couplePairPartialIndexInitializer(MongoTemplate mongoTemplate) {
        return args -> {
            mongoTemplate.indexOps(CouplePairEntity.class).ensureIndex(
                    new Index()
                            .on("activeUserIds", Sort.Direction.ASC)
                            .unique()
                            .partial(PartialIndexFilter.of(Criteria.where("status").is("ACTIVE")))
                            .named("uq_couple_pairs_active_member")
            );
            dropLegacyDeviceIndexIfPresent(mongoTemplate);
        };
    }

    private void dropLegacyDeviceIndexIfPresent(MongoTemplate mongoTemplate) {
        try {
            IndexOperations deviceIndexOps = mongoTemplate.indexOps(DeviceEntity.class);
            boolean hasLegacyIndex = deviceIndexOps.getIndexInfo().stream()
                    .anyMatch(info -> LEGACY_DEVICE_USER_ACTIVE_INDEX.equals(info.getName()));
            if (hasLegacyIndex) {
                deviceIndexOps.dropIndex(LEGACY_DEVICE_USER_ACTIVE_INDEX);
                log.info("Dropped legacy MongoDB index '{}' on devices collection", LEGACY_DEVICE_USER_ACTIVE_INDEX);
            }
        } catch (Exception ex) {
            log.warn("Could not drop legacy MongoDB index '{}': {}", LEGACY_DEVICE_USER_ACTIVE_INDEX, ex.getMessage());
        }
    }
}
