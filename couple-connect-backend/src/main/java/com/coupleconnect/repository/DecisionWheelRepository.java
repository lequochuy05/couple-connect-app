package com.coupleconnect.repository;

import com.coupleconnect.entity.DecisionWheelEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface DecisionWheelRepository extends MongoRepository<DecisionWheelEntity, UUID> {
    Optional<DecisionWheelEntity> findByCouplePairId(UUID couplePairId);
}
