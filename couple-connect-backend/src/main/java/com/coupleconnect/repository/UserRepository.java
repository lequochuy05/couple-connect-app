package com.coupleconnect.repository;

import com.coupleconnect.common.AccountStatus;
import com.coupleconnect.entity.UserEntity;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface UserRepository extends MongoRepository<UserEntity, UUID> {
    Optional<UserEntity> findByEmailIgnoreCase(String email);
    Optional<UserEntity> findByIdAndAccountStatus(UUID id, AccountStatus accountStatus);
    boolean existsByEmailIgnoreCase(String email);
}
