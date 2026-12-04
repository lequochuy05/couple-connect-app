package com.coupleconnect.config;

import com.coupleconnect.common.BaseAuditableEntity;
import com.coupleconnect.entity.CouplePairEntity;
import java.time.Clock;
import java.time.Instant;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.index.Index;
import org.springframework.data.mongodb.core.index.PartialIndexFilter;
import org.springframework.data.mongodb.core.mapping.event.BeforeConvertCallback;
import org.springframework.data.mongodb.core.query.Criteria;

@Configuration
public class MongoConfig {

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
        return args -> mongoTemplate.indexOps(CouplePairEntity.class).ensureIndex(
                new Index()
                        .on("activeUserIds", Sort.Direction.ASC)
                        .unique()
                        .partial(PartialIndexFilter.of(Criteria.where("status").is("ACTIVE")))
                        .named("uq_couple_pairs_active_member")
        );
    }
}
