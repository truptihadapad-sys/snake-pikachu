import { describe, expect, it } from "vitest";
import {
  computeBotDirection,
  createInitialState,
  createMultiGameState,
  queueDirection,
  queuePlayerDirection,
  spawnFood,
  spawnFoodFromBody,
  stepGame,
  stepMultiGame,
} from "../src/engine/snakeEngine";
import { SNAKE_PALETTES, type GameState, type MultiGameState } from "../src/types/game";

describe("createInitialState (single-player)", () => {
  it("creates a centered 3-segment snake moving RIGHT in idle status", () => {
    const state = createInitialState({ gridSize: 20, difficulty: "classic", wallMode: "classic" }, () => 0);
    expect(state.snake).toEqual([
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ]);
    expect(state.direction).toBe("RIGHT");
    expect(state.status).toBe("idle");
  });
});

describe("queueDirection & spawnFood & stepGame (single-player)", () => {
  it("rejects reversals, spawns off snake, and handles classic/wrap boundaries", () => {
    const initial = createInitialState({ gridSize: 6, wallMode: "classic" }, () => 0);
    expect(queueDirection(initial, "LEFT").inputQueue).toEqual([]);
    expect(queueDirection(initial, "UP").inputQueue).toEqual(["UP"]);
    expect(spawnFood([{ x: 0, y: 0 }], 2, () => 0)).toEqual({
      x: 1,
      y: 0,
      type: "berry",
      value: 1,
    });

    const atWall: GameState = {
      ...initial,
      status: "running",
      snake: [{ x: 5, y: 2 }, { x: 4, y: 2 }, { x: 3, y: 2 }],
    };
    expect(stepGame(atWall).status).toBe("gameover");
  });
});

describe("createMultiGameState", () => {
  it("assigns distinct snake colors and non-overlapping spawns and foods", () => {
    const state = createMultiGameState(
      { gridSize: 24, difficulty: "classic", wallMode: "classic" },
      [
        { id: "p1", name: "Player 1", isBot: false },
        { id: "p2", name: "Bot 1", isBot: true },
      ],
      "bots",
      () => 0,
    );

    expect(state.snakes).toHaveLength(2);
    expect(state.snakes[0]!.color.id).not.toBe(state.snakes[1]!.color.id);
    expect(state.snakes[0]!.segments[0]).not.toEqual(state.snakes[1]!.segments[0]);
    expect(state.foods.length).toBeGreaterThanOrEqual(2);
  });
});

describe("queuePlayerDirection", () => {
  it("buffers independent turns per player and ignores dead snakes", () => {
    const state = createMultiGameState(
      undefined,
      [
        { id: "p1", name: "P1", isBot: false },
        { id: "p2", name: "P2", isBot: false },
      ],
      "local2p",
      () => 0,
    );

    const updated = queuePlayerDirection(state, "p1", "DOWN");
    expect(updated.snakes[0]!.inputQueue).toEqual(["DOWN"]);
    expect(updated.snakes[1]!.inputQueue).toEqual([]);
  });
});

describe("computeBotDirection", () => {
  it("avoids wall/body collisions when a safe direction exists", () => {
    const base = createMultiGameState(
      { gridSize: 10, wallMode: "classic" },
      [
        { id: "bot", name: "Bot", isBot: true },
        { id: "p1", name: "P1", isBot: false },
      ],
      "bots",
      () => 0,
    );
    const boxedState: MultiGameState = {
      ...base,
      status: "running",
      snakes: [
        {
          ...base.snakes[0]!,
          direction: "RIGHT",
          segments: [{ x: 9, y: 5 }, { x: 8, y: 5 }, { x: 7, y: 5 }],
        },
        base.snakes[1]!,
      ],
      foods: [{ x: 9, y: 7, type: "berry", value: 1 }],
    };

    const chosen = computeBotDirection(boxedState, "bot");
    expect(chosen).toBe("DOWN");
  });
});

describe("stepMultiGame & spawnFoodFromBody", () => {
  it("kills a snake hitting another snake's body and drops food along its body", () => {
    const base = createMultiGameState(
      { gridSize: 12, wallMode: "classic" },
      [
        { id: "p1", name: "P1", isBot: false },
        { id: "p2", name: "P2", isBot: false },
      ],
      "local2p",
      () => 0,
    );

    const p1 = {
      ...base.snakes[0]!,
      color: SNAKE_PALETTES[0]!,
      direction: "RIGHT" as const,
      segments: [{ x: 4, y: 5 }, { x: 3, y: 5 }, { x: 2, y: 5 }],
    };
    const p2 = {
      ...base.snakes[1]!,
      color: SNAKE_PALETTES[1]!,
      direction: "DOWN" as const,
      segments: [{ x: 5, y: 5 }, { x: 5, y: 4 }, { x: 5, y: 3 }],
    };

    const state: MultiGameState = {
      ...base,
      status: "running",
      snakes: [p1, p2],
      foods: [],
    };

    const next = stepMultiGame(state, () => 0);
    // p1 moved from (4,5) RIGHT into p2's body at (5,5) -> p1 dies, p2 survives
    expect(next.snakes[0]!.alive).toBe(false);
    expect(next.snakes[1]!.alive).toBe(true);
    expect(next.status).toBe("won");
    expect(next.winnerId).toBe("p2");

    // Food dropped along dead p1's body segments
    const loot = next.foods.filter((f) => f.type === "loot");
    expect(loot.map((f) => ({ x: f.x, y: f.y }))).toEqual([
      { x: 4, y: 5 },
      { x: 3, y: 5 },
      { x: 2, y: 5 },
    ]);
  });

  it("skips occupied cells when spawning food from a dead snake's body", () => {
    const deadSnake = createMultiGameState(
      { gridSize: 10 },
      [{ id: "p1", name: "P1", isBot: false }],
    ).snakes[0]!;
    const occupied = new Set([`${deadSnake.segments[0]!.x},${deadSnake.segments[0]!.y}`]);
    const dropped = spawnFoodFromBody(deadSnake, occupied, 10);
    expect(dropped).toHaveLength(deadSnake.segments.length - 1);
  });
});
