package com.coupleconnect.repository;

import com.coupleconnect.entity.CaroGameEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface CaroGameRepository extends MongoRepository<CaroGameEntity, UUID> {
    Optional<CaroGameEntity> findByCouplePairId(UUID couplePairId);
}
