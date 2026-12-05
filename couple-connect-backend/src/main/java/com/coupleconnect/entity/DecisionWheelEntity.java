package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "decision_wheels")
public class DecisionWheelEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    @Indexed(unique = true)
    private UUID couplePairId;

    private String title = "Hôm nay ăn gì / làm gì?";

    private List<String> options = new ArrayList<>();

    private String lastSpinId;

    private Integer lastWinningIndex;

    private String lastWinningOption;

    private UUID lastSpunByUserId;

    private Instant lastSpunAt;

    public UUID getId() {
        return id;
    }

    public UUID getCouplePairId() {
        return couplePairId;
    }

    public void setCouplePairId(UUID couplePairId) {
        this.couplePairId = couplePairId;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public List<String> getOptions() {
        return options;
    }

    public void setOptions(List<String> options) {
        this.options = options;
    }

    public String getLastSpinId() {
        return lastSpinId;
    }

    public void setLastSpinId(String lastSpinId) {
        this.lastSpinId = lastSpinId;
    }

    public Integer getLastWinningIndex() {
        return lastWinningIndex;
    }

    public void setLastWinningIndex(Integer lastWinningIndex) {
        this.lastWinningIndex = lastWinningIndex;
    }

    public String getLastWinningOption() {
        return lastWinningOption;
    }

    public void setLastWinningOption(String lastWinningOption) {
        this.lastWinningOption = lastWinningOption;
    }

    public UUID getLastSpunByUserId() {
        return lastSpunByUserId;
    }

    public void setLastSpunByUserId(UUID lastSpunByUserId) {
        this.lastSpunByUserId = lastSpunByUserId;
    }

    public Instant getLastSpunAt() {
        return lastSpunAt;
    }

    public void setLastSpunAt(Instant lastSpunAt) {
        this.lastSpunAt = lastSpunAt;
    }
}
