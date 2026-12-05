package com.coupleconnect.entity;

import com.coupleconnect.common.BaseAuditableEntity;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "caro_games")
public class CaroGameEntity extends BaseAuditableEntity {

    @Id
    private UUID id = UUID.randomUUID();

    @Indexed(unique = true)
    private UUID couplePairId;

    private int boardSize = 15;

    private UUID playerXUserId;

    private UUID playerOUserId;

    private UUID currentTurnUserId;

    private String status = "PLAYING";

    private UUID winnerUserId;

    private List<String> cells = new ArrayList<>();

    private Integer lastMoveRow;

    private Integer lastMoveCol;

    private List<Integer> winningCells = new ArrayList<>();

    private int roundNumber = 1;

    private Map<String, Integer> scores = new HashMap<>();

    private int draws = 0;

    private Instant lastMoveAt;

    public UUID getId() {
        return id;
    }

    public UUID getCouplePairId() {
        return couplePairId;
    }

    public void setCouplePairId(UUID couplePairId) {
        this.couplePairId = couplePairId;
    }

    public int getBoardSize() {
        return boardSize;
    }

    public void setBoardSize(int boardSize) {
        this.boardSize = boardSize;
    }

    public UUID getPlayerXUserId() {
        return playerXUserId;
    }

    public void setPlayerXUserId(UUID playerXUserId) {
        this.playerXUserId = playerXUserId;
    }

    public UUID getPlayerOUserId() {
        return playerOUserId;
    }

    public void setPlayerOUserId(UUID playerOUserId) {
        this.playerOUserId = playerOUserId;
    }

    public UUID getCurrentTurnUserId() {
        return currentTurnUserId;
    }

    public void setCurrentTurnUserId(UUID currentTurnUserId) {
        this.currentTurnUserId = currentTurnUserId;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public UUID getWinnerUserId() {
        return winnerUserId;
    }

    public void setWinnerUserId(UUID winnerUserId) {
        this.winnerUserId = winnerUserId;
    }

    public List<String> getCells() {
        return cells;
    }

    public void setCells(List<String> cells) {
        this.cells = cells;
    }

    public Integer getLastMoveRow() {
        return lastMoveRow;
    }

    public void setLastMoveRow(Integer lastMoveRow) {
        this.lastMoveRow = lastMoveRow;
    }

    public Integer getLastMoveCol() {
        return lastMoveCol;
    }

    public void setLastMoveCol(Integer lastMoveCol) {
        this.lastMoveCol = lastMoveCol;
    }

    public List<Integer> getWinningCells() {
        return winningCells;
    }

    public void setWinningCells(List<Integer> winningCells) {
        this.winningCells = winningCells;
    }

    public int getRoundNumber() {
        return roundNumber;
    }

    public void setRoundNumber(int roundNumber) {
        this.roundNumber = roundNumber;
    }

    public Map<String, Integer> getScores() {
        return scores;
    }

    public void setScores(Map<String, Integer> scores) {
        this.scores = scores;
    }

    public int getDraws() {
        return draws;
    }

    public void setDraws(int draws) {
        this.draws = draws;
    }

    public Instant getLastMoveAt() {
        return lastMoveAt;
    }

    public void setLastMoveAt(Instant lastMoveAt) {
        this.lastMoveAt = lastMoveAt;
    }
}
