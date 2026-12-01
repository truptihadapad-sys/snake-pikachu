import { describe, expect, it } from "vitest";
import {
  createInitialState,
  queueDirection,
  spawnFood,
  stepGame,
} from "../src/engine/snakeEngine";
import type { GameState } from "../src/types/game";

describe("createInitialState", () => {
  it("creates a centered 3-segment snake moving RIGHT in idle status", () => {
    const state = createInitialState({ gridSize: 20, difficulty: "classic", wallMode: "classic" }, () => 0);
    expect(state.snake).toEqual([
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ]);
    expect(state.direction).toBe("RIGHT");
    expect(state.score).toBe(0);
    expect(state.level).toBe(1);
    expect(state.status).toBe("idle");
    expect(state.food).not.toBeNull();
    expect(
      state.snake.some((s) => s.x === state.food?.x && s.y === state.food?.y),
    ).toBe(false);
  });
});

describe("queueDirection", () => {
  it("buffers up to two valid 90-degree turns and rejects duplicates or 180-degree reversals", () => {
    const initial = createInitialState(undefined, () => 0);
    // Reject direct reversal (LEFT while moving RIGHT) and duplicate (RIGHT)
    expect(queueDirection(initial, "LEFT").inputQueue).toEqual([]);
    expect(queueDirection(initial, "RIGHT").inputQueue).toEqual([]);

    // Accept UP then LEFT (valid 90-degree sequence within one tick), cap at 2
    const turnedUp = queueDirection(initial, "UP");
    expect(turnedUp.inputQueue).toEqual(["UP"]);

    const turnedLeft = queueDirection(turnedUp, "LEFT");
    expect(turnedLeft.inputQueue).toEqual(["UP", "LEFT"]);

    const extraTurn = queueDirection(turnedLeft, "DOWN");
    expect(extraTurn.inputQueue).toEqual(["UP", "LEFT"]);
  });
});

describe("spawnFood", () => {
  it("excludes snake cells and returns null when board is full", () => {
    const smallSnake = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ];
    const food = spawnFood(smallSnake, 2, () => 0);
    expect(food).toEqual({ x: 0, y: 1, type: "berry" });

    const fullBoard = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ];
    expect(spawnFood(fullBoard, 2, () => 0)).toBeNull();
  });
});

describe("stepGame", () => {
  it("does not advance when status is not running", () => {
    const idle = createInitialState(undefined, () => 0);
    expect(stepGame(idle)).toEqual(idle);
  });

  it("grows snake, increments score, and speeds up when eating food", () => {
    const base = createInitialState({ gridSize: 10, difficulty: "classic", wallMode: "classic" }, () => 0);
    const running: GameState = {
      ...base,
      status: "running",
      food: { x: base.snake[0]!.x + 1, y: base.snake[0]!.y, type: "berry" },
    };

    const next = stepGame(running, () => 0);
    expect(next.snake).toHaveLength(4);
    expect(next.score).toBe(1);
    expect(next.tickIntervalMs).toBeLessThan(running.tickIntervalMs);
    expect(next.food).not.toBeNull();
  });

  it("ends the game on classic wall collision and wraps on wrap mode", () => {
    const classicBase = createInitialState({ gridSize: 5, difficulty: "classic", wallMode: "classic" }, () => 0);
    const atRightWall: GameState = {
      ...classicBase,
      status: "running",
      snake: [
        { x: 4, y: 2 },
        { x: 3, y: 2 },
        { x: 2, y: 2 },
      ],
      food: { x: 0, y: 0, type: "berry" },
    };
    expect(stepGame(atRightWall).status).toBe("gameover");

    const wrapState: GameState = {
      ...atRightWall,
      config: { ...atRightWall.config, wallMode: "wrap" },
    };
    const wrapped = stepGame(wrapState);
    expect(wrapped.status).toBe("running");
    expect(wrapped.snake[0]).toEqual({ x: 0, y: 2 });
  });

  it("detects self-collision while allowing movement into a vacating tail cell", () => {
    const base = createInitialState({ gridSize: 6, difficulty: "classic", wallMode: "classic" }, () => 0);
    const tailChase: GameState = {
      ...base,
      status: "running",
      direction: "UP",
      snake: [
        { x: 2, y: 2 },
        { x: 3, y: 2 },
        { x: 3, y: 1 },
        { x: 2, y: 1 },
      ],
      food: { x: 0, y: 0, type: "berry" },
    };
    const chased = stepGame(tailChase);
    expect(chased.status).toBe("running");
    expect(chased.snake[0]).toEqual({ x: 2, y: 1 });

    const selfHit: GameState = {
      ...tailChase,
      direction: "RIGHT",
      snake: [
        { x: 2, y: 2 },
        { x: 2, y: 1 },
        { x: 3, y: 1 },
        { x: 3, y: 2 },
        { x: 3, y: 3 },
      ],
    };
    expect(stepGame(selfHit).status).toBe("gameover");
  });

  it("transitions to won when eating the last empty cell on the board", () => {
    const base = createInitialState({ gridSize: 2, difficulty: "classic", wallMode: "classic" }, () => 0);
    const almostFull: GameState = {
      ...base,
      config: { gridSize: 5, difficulty: "classic", wallMode: "classic" },
      status: "running",
      direction: "RIGHT",
      snake: [
        { x: 0, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ],
      food: { x: 1, y: 0, type: "berry" },
    };
    // Verify won state on a 2x2 grid directly
    const twoByTwo: GameState = {
      ...almostFull,
      config: { gridSize: 2, difficulty: "classic", wallMode: "classic" },
    };
    const won = stepGame(twoByTwo);
    expect(won.status).toBe("won");
    expect(won.food).toBeNull();
  });
});
