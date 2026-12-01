export interface Point {
  readonly x: number;
  readonly y: number;
}

export type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";

export type GameStatus = "idle" | "running" | "paused" | "gameover" | "won";

export type Difficulty = "chill" | "classic" | "turbo";

export type WallMode = "classic" | "wrap";

export interface FoodItem {
  readonly x: number;
  readonly y: number;
  readonly type: "berry";
}

export interface GameConfig {
  readonly gridSize: number;
  readonly difficulty: Difficulty;
  readonly wallMode: WallMode;
}

export interface GameSettings {
  readonly difficulty: Difficulty;
  readonly wallMode: WallMode;
  readonly muted: boolean;
}

export interface GameState {
  readonly config: GameConfig;
  readonly snake: readonly Point[];
  readonly direction: Direction;
  readonly inputQueue: readonly Direction[];
  readonly food: FoodItem | null;
  readonly score: number;
  readonly level: number;
  readonly tickIntervalMs: number;
  readonly status: GameStatus;
}

export interface DifficultyPreset {
  readonly baseIntervalMs: number;
  readonly minIntervalMs: number;
  readonly stepReductionMs: number;
}

export const DEFAULT_GRID_SIZE = 20;

export const DIFFICULTY_PRESETS: Record<Difficulty, DifficultyPreset> = {
  chill: { baseIntervalMs: 170, minIntervalMs: 90, stepReductionMs: 3 },
  classic: { baseIntervalMs: 130, minIntervalMs: 65, stepReductionMs: 4 },
  turbo: { baseIntervalMs: 95, minIntervalMs: 48, stepReductionMs: 4 },
};

export const DIRECTION_VECTORS: Record<Direction, Point> = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

export const OPPOSITE_DIRECTION: Record<Direction, Direction> = {
  UP: "DOWN",
  DOWN: "UP",
  LEFT: "RIGHT",
  RIGHT: "LEFT",
};
