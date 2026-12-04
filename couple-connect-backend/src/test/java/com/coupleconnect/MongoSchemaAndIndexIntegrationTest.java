package com.coupleconnect;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.coupleconnect.common.CoupleStatus;
import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.UserEntity;
import com.coupleconnect.repository.CouplePairRepository;
import com.coupleconnect.repository.UserRepository;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;

class MongoSchemaAndIndexIntegrationTest extends IntegrationTestBase {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CouplePairRepository couplePairRepository;

    @Test
    void contextLoadsEnforcesSingleActiveCouplePartialIndexAndAllowsRepairAfterDisconnect() {
        UserEntity u1 = createUser("a-" + UUID.randomUUID() + "@example.com");
        UserEntity u2 = createUser("b-" + UUID.randomUUID() + "@example.com");
        UserEntity u3 = createUser("c-" + UUID.randomUUID() + "@example.com");

        CouplePairEntity pair1 = buildPair(u1.getId(), u2.getId(), u1.getId());
        pair1 = couplePairRepository.save(pair1);

        assertThat(couplePairRepository.existsActiveCoupleForUser(u1.getId())).isTrue();

        CouplePairEntity duplicateActivePair = buildPair(u1.getId(), u3.getId(), u1.getId());
        assertThatThrownBy(() -> couplePairRepository.save(duplicateActivePair))
                .isInstanceOf(DuplicateKeyException.class);

        pair1.setStatus(CoupleStatus.DISCONNECTED);
        pair1.setDisconnectedAt(Instant.now());
        pair1.setDisconnectedBy(u1.getId());
        couplePairRepository.save(pair1);

        CouplePairEntity newPair = couplePairRepository.save(buildPair(u1.getId(), u3.getId(), u1.getId()));
        assertThat(newPair.getStatus()).isEqualTo(CoupleStatus.ACTIVE);
        assertThat(couplePairRepository.findByUserIdAndStatus(u1.getId(), CoupleStatus.ACTIVE)).isPresent();
    }

    private CouplePairEntity buildPair(UUID first, UUID second, UUID initiator) {
        CouplePairEntity pair = new CouplePairEntity();
        UUID a = first.compareTo(second) < 0 ? first : second;
        UUID b = first.compareTo(second) < 0 ? second : first;
        pair.setUserAId(a);
        pair.setUserBId(b);
        pair.setInitiatedBy(initiator);
        pair.setStatus(CoupleStatus.ACTIVE);
        pair.setPairedAt(Instant.now());
        return pair;
    }

    private UserEntity createUser(String email) {
        UserEntity user = new UserEntity();
        user.setEmail(email);
        user.setPasswordHash("hashed");
        user.setDisplayName("Test User");
        user.setTimezone("Asia/Ho_Chi_Minh");
        return userRepository.save(user);
    }
}
