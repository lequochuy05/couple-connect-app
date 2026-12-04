package com.coupleconnect.repository;

import com.coupleconnect.common.CoupleStatus;
import com.coupleconnect.entity.CouplePairEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;

public interface CouplePairRepository extends MongoRepository<CouplePairEntity, UUID> {

    @Query("{ 'status': ?1, '$or': [ { 'userAId': ?0 }, { 'userBId': ?0 } ] }")
    Optional<CouplePairEntity> findByUserIdAndStatus(UUID userId, CoupleStatus status);

    @Query(value = "{ 'status': 'ACTIVE', '$or': [ { 'userAId': ?0 }, { 'userBId': ?0 } ] }", exists = true)
    boolean existsActiveCoupleForUser(UUID userId);
}
