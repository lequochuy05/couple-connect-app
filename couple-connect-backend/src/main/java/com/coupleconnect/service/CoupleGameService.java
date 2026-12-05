package com.coupleconnect.service;

import com.coupleconnect.dto.request.CaroMoveRequest;
import com.coupleconnect.dto.request.UpdateWheelOptionsRequest;
import com.coupleconnect.dto.response.CaroGameResponse;
import com.coupleconnect.dto.response.DecisionWheelResponse;
import com.coupleconnect.entity.CaroGameEntity;
import com.coupleconnect.entity.CouplePairEntity;
import com.coupleconnect.entity.DecisionWheelEntity;
import com.coupleconnect.exception.BadRequestException;
import com.coupleconnect.repository.CaroGameRepository;
import com.coupleconnect.repository.DecisionWheelRepository;
import com.coupleconnect.websocket.RealtimeLocationSocketHandler;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.stereotype.Service;

@Service
public class CoupleGameService {

    static final int BOARD_SIZE = 15;
    static final List<String> DEFAULT_WHEEL_OPTIONS = List.of(
            "Trà sữa \uD83E\uDDCB",
            "Bún bò \uD83C\uDF5C",
            "Lẩu nướng \uD83C\uDF72",
            "Đi xem phim \uD83C\uDFAC",
            "Gà rán \uD83C\uDF57",
            "Đi dạo hóng gió \uD83C\uDF19"
    );

    private static final int[][] CARO_DIRECTIONS = {
            {0, 1},
            {1, 0},
            {1, 1},
            {1, -1}
    };

    private final CaroGameRepository caroGameRepository;
    private final DecisionWheelRepository wheelRepository;
    private final CoupleAuthorizationService authorizationService;
    private final RealtimeLocationSocketHandler socketHandler;
    private final Clock clock;

    public CoupleGameService(
            CaroGameRepository caroGameRepository,
            DecisionWheelRepository wheelRepository,
            CoupleAuthorizationService authorizationService,
            RealtimeLocationSocketHandler socketHandler,
            Clock clock
    ) {
        this.caroGameRepository = caroGameRepository;
        this.wheelRepository = wheelRepository;
        this.authorizationService = authorizationService;
        this.socketHandler = socketHandler;
        this.clock = clock;
    }

    public CaroGameResponse getOrCreateCaroGame(UUID userId) {
        CouplePairEntity pair = authorizationService.requireActivePair(userId);
        return toCaroResponse(loadOrCreateCaroEntity(pair));
    }

    public CaroGameResponse makeCaroMove(UUID userId, CaroMoveRequest request) {
        CouplePairEntity pair = authorizationService.requireActivePair(userId);
        CaroGameEntity game = loadOrCreateCaroEntity(pair);

        if (!"PLAYING".equals(game.getStatus())) {
            throw new BadRequestException("GAME_FINISHED", "Ván đấu đã kết thúc, hãy bấm Chơi ván mới.");
        }
        if (!userId.equals(game.getCurrentTurnUserId())) {
            throw new BadRequestException("NOT_YOUR_TURN", "Đang là lượt của người thương.");
        }

        int boardSize = game.getBoardSize() > 0 ? game.getBoardSize() : BOARD_SIZE;
        if (request.row() < 0 || request.row() >= boardSize || request.col() < 0 || request.col() >= boardSize) {
            throw new BadRequestException("INVALID_CELL", "Nước đi nằm ngoài bàn cờ.");
        }

        ensureCellsInitialized(game, boardSize);
        int idx = request.row() * boardSize + request.col();
        if (!game.getCells().get(idx).isEmpty()) {
            throw new BadRequestException("CELL_OCCUPIED", "Ô này đã được đánh rồi.");
        }

        String mark = userId.equals(game.getPlayerXUserId()) ? "X" : "O";
        game.getCells().set(idx, mark);
        game.setLastMoveRow(request.row());
        game.setLastMoveCol(request.col());
        game.setLastMoveAt(clock.instant());

        List<Integer> winningLine = findWinningLine(game.getCells(), boardSize, request.row(), request.col(), mark);
        if (!winningLine.isEmpty()) {
            game.setStatus("X".equals(mark) ? "X_WON" : "O_WON");
            game.setWinnerUserId(userId);
            game.setWinningCells(winningLine);
            game.getScores().merge(userId.toString(), 1, Integer::sum);
        } else if (game.getCells().stream().noneMatch(String::isEmpty)) {
            game.setStatus("DRAW");
            game.setDraws(game.getDraws() + 1);
        } else {
            game.setCurrentTurnUserId(pair.partnerOf(userId));
        }

        game = caroGameRepository.save(game);
        CaroGameResponse response = toCaroResponse(game);
        socketHandler.pushCaroGameUpdate(pair.partnerOf(userId), response);
        return response;
    }

    public CaroGameResponse resetCaroGame(UUID userId) {
        CouplePairEntity pair = authorizationService.requireActivePair(userId);
        CaroGameEntity game = loadOrCreateCaroEntity(pair);
        int boardSize = game.getBoardSize() > 0 ? game.getBoardSize() : BOARD_SIZE;

        UUID nextX = game.getPlayerOUserId() != null ? game.getPlayerOUserId() : pair.getUserBId();
        UUID nextO = game.getPlayerXUserId() != null ? game.getPlayerXUserId() : pair.getUserAId();

        game.setPlayerXUserId(nextX);
        game.setPlayerOUserId(nextO);
        game.setCurrentTurnUserId(nextX);
        game.setStatus("PLAYING");
        game.setWinnerUserId(null);
        game.setCells(new ArrayList<>(Collections.nCopies(boardSize * boardSize, "")));
        game.setLastMoveRow(null);
        game.setLastMoveCol(null);
        game.setWinningCells(new ArrayList<>());
        game.setRoundNumber(game.getRoundNumber() + 1);
        game.setLastMoveAt(clock.instant());

        game = caroGameRepository.save(game);
        CaroGameResponse response = toCaroResponse(game);
        socketHandler.pushCaroGameUpdate(pair.partnerOf(userId), response);
        return response;
    }

    public DecisionWheelResponse getOrCreateWheel(UUID userId) {
        CouplePairEntity pair = authorizationService.requireActivePair(userId);
        return toWheelResponse(loadOrCreateWheelEntity(pair));
    }

    public DecisionWheelResponse updateWheelOptions(UUID userId, UpdateWheelOptionsRequest request) {
        CouplePairEntity pair = authorizationService.requireActivePair(userId);
        DecisionWheelEntity wheel = loadOrCreateWheelEntity(pair);

        List<String> cleaned = request.options().stream()
                .map(opt -> opt != null ? opt.trim() : "")
                .filter(opt -> !opt.isEmpty())
                .toList();
        if (cleaned.size() < 2 || cleaned.size() > 12) {
            throw new BadRequestException("INVALID_WHEEL_OPTIONS", "Vòng quay cần từ 2 đến 12 lựa chọn.");
        }

        wheel.setOptions(new ArrayList<>(cleaned));
        if (request.title() != null && !request.title().isBlank()) {
            wheel.setTitle(request.title().trim());
        }
        if (wheel.getLastWinningIndex() != null && wheel.getLastWinningIndex() >= cleaned.size()) {
            wheel.setLastSpinId(null);
            wheel.setLastWinningIndex(null);
            wheel.setLastWinningOption(null);
        }

        wheel = wheelRepository.save(wheel);
        DecisionWheelResponse response = toWheelResponse(wheel);
        socketHandler.pushDecisionWheelUpdate(pair.partnerOf(userId), response);
        return response;
    }

    public DecisionWheelResponse spinWheel(UUID userId) {
        CouplePairEntity pair = authorizationService.requireActivePair(userId);
        DecisionWheelEntity wheel = loadOrCreateWheelEntity(pair);
        if (wheel.getOptions() == null || wheel.getOptions().size() < 2) {
            throw new BadRequestException("INVALID_WHEEL_OPTIONS", "Vòng quay cần ít nhất 2 lựa chọn.");
        }

        int winIdx = ThreadLocalRandom.current().nextInt(wheel.getOptions().size());
        wheel.setLastSpinId(UUID.randomUUID().toString());
        wheel.setLastWinningIndex(winIdx);
        wheel.setLastWinningOption(wheel.getOptions().get(winIdx));
        wheel.setLastSpunByUserId(userId);
        wheel.setLastSpunAt(clock.instant());

        wheel = wheelRepository.save(wheel);
        DecisionWheelResponse response = toWheelResponse(wheel);
        socketHandler.pushDecisionWheelUpdate(pair.partnerOf(userId), response);
        return response;
    }

    static List<Integer> findWinningLine(
            List<String> cells,
            int boardSize,
            int row,
            int col,
            String mark
    ) {
        for (int[] dir : CARO_DIRECTIONS) {
            List<Integer> line = new ArrayList<>();
            line.add(row * boardSize + col);

            for (int sign : new int[]{1, -1}) {
                int r = row + dir[0] * sign;
                int c = col + dir[1] * sign;
                while (r >= 0 && r < boardSize && c >= 0 && c < boardSize) {
                    int idx = r * boardSize + c;
                    if (!mark.equals(cells.get(idx))) {
                        break;
                    }
                    line.add(idx);
                    r += dir[0] * sign;
                    c += dir[1] * sign;
                }
            }

            if (line.size() >= 5) {
                Collections.sort(line);
                return line;
            }
        }
        return List.of();
    }

    private CaroGameEntity loadOrCreateCaroEntity(CouplePairEntity pair) {
        return caroGameRepository.findByCouplePairId(pair.getId())
                .orElseGet(() -> {
                    CaroGameEntity entity = new CaroGameEntity();
                    entity.setCouplePairId(pair.getId());
                    entity.setBoardSize(BOARD_SIZE);
                    entity.setPlayerXUserId(pair.getUserAId());
                    entity.setPlayerOUserId(pair.getUserBId());
                    entity.setCurrentTurnUserId(pair.getUserAId());
                    entity.setStatus("PLAYING");
                    entity.setCells(new ArrayList<>(Collections.nCopies(BOARD_SIZE * BOARD_SIZE, "")));
                    entity.setWinningCells(new ArrayList<>());
                    return caroGameRepository.save(entity);
                });
    }

    private void ensureCellsInitialized(CaroGameEntity game, int boardSize) {
        int expectedSize = boardSize * boardSize;
        if (game.getCells() == null || game.getCells().size() != expectedSize) {
            game.setCells(new ArrayList<>(Collections.nCopies(expectedSize, "")));
        }
    }

    private DecisionWheelEntity loadOrCreateWheelEntity(CouplePairEntity pair) {
        return wheelRepository.findByCouplePairId(pair.getId())
                .orElseGet(() -> {
                    DecisionWheelEntity entity = new DecisionWheelEntity();
                    entity.setCouplePairId(pair.getId());
                    entity.setTitle("Hôm nay ăn gì / làm gì?");
                    entity.setOptions(new ArrayList<>(DEFAULT_WHEEL_OPTIONS));
                    return wheelRepository.save(entity);
                });
    }

    private CaroGameResponse toCaroResponse(CaroGameEntity game) {
        return new CaroGameResponse(
                game.getCouplePairId(),
                game.getBoardSize(),
                game.getPlayerXUserId(),
                game.getPlayerOUserId(),
                game.getCurrentTurnUserId(),
                game.getStatus(),
                game.getWinnerUserId(),
                List.copyOf(game.getCells()),
                game.getLastMoveRow(),
                game.getLastMoveCol(),
                game.getWinningCells() != null ? List.copyOf(game.getWinningCells()) : List.of(),
                game.getRoundNumber(),
                game.getScores() != null ? Map.copyOf(game.getScores()) : Map.of(),
                game.getDraws(),
                game.getLastMoveAt()
        );
    }

    private DecisionWheelResponse toWheelResponse(DecisionWheelEntity wheel) {
        return new DecisionWheelResponse(
                wheel.getCouplePairId(),
                wheel.getTitle(),
                wheel.getOptions() != null ? List.copyOf(wheel.getOptions()) : List.of(),
                wheel.getLastSpinId(),
                wheel.getLastWinningIndex(),
                wheel.getLastWinningOption(),
                wheel.getLastSpunByUserId(),
                wheel.getLastSpunAt()
        );
    }
}
