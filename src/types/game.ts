export interface Point {
  readonly x: number;
  readonly y: number;
}

export type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";

export type GameStatus = "idle" | "running" | "paused" | "gameover" | "won";

export type Difficulty = "chill" | "classic" | "turbo";

export type WallMode = "classic" | "wrap";

export type GameMode = "bots" | "local2p" | "online-host" | "online-guest";

export interface SnakeColorPalette {
  readonly id: string;
  readonly name: string;
  readonly primary: string;
  readonly secondary: string;
  readonly accent: string;
  readonly stripe: string;
}

export interface FoodItem {
  readonly x: number;
  readonly y: number;
  readonly type: "berry" | "loot";
  readonly value?: number;
  readonly color?: string;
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

export interface PlayerSpec {
  readonly id: string;
  readonly name: string;
  readonly isBot: boolean;
  readonly paletteIndex?: number;
}

export interface SnakePlayer {
  readonly id: string;
  readonly name: string;
  readonly isBot: boolean;
  readonly alive: boolean;
  readonly color: SnakeColorPalette;
  readonly segments: readonly Point[];
  readonly direction: Direction;
  readonly inputQueue: readonly Direction[];
  readonly score: number;
}

export interface MultiGameState {
  readonly config: GameConfig;
  readonly mode: GameMode;
  readonly snakes: readonly SnakePlayer[];
  readonly foods: readonly FoodItem[];
  readonly status: GameStatus;
  readonly winnerId: string | null;
  readonly tickIntervalMs: number;
  readonly tickCount: number;
}

export interface DifficultyPreset {
  readonly baseIntervalMs: number;
  readonly minIntervalMs: number;
  readonly stepReductionMs: number;
}

export const DEFAULT_GRID_SIZE = 20;
export const MULTIPLAYER_GRID_SIZE = 28;

export const SNAKE_PALETTES: readonly SnakeColorPalette[] = [
  {
    id: "gold",
    name: "Electric Gold",
    primary: "#fde047",
    secondary: "#eab308",
    accent: "#ef4444",
    stripe: "#92400e",
  },
  {
    id: "crimson",
    name: "Crimson Flame",
    primary: "#f87171",
    secondary: "#dc2626",
    accent: "#fde047",
    stripe: "#7f1d1d",
  },
  {
    id: "cyan",
    name: "Azure Bolt",
    primary: "#38bdf8",
    secondary: "#0284c7",
    accent: "#fde047",
    stripe: "#0c4a6e",
  },
  {
    id: "emerald",
    name: "Emerald Leaf",
    primary: "#4ade80",
    secondary: "#16a34a",
    accent: "#fb923c",
    stripe: "#14532d",
  },
  {
    id: "violet",
    name: "Violet Spark",
    primary: "#c084fc",
    secondary: "#9333ea",
    accent: "#fde047",
    stripe: "#581c87",
  },
  {
    id: "tangerine",
    name: "Solar Flare",
    primary: "#fb923c",
    secondary: "#ea580c",
    accent: "#fef08a",
    stripe: "#7c2d12",
  },
];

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
