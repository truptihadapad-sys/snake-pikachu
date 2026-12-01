import {
  DEFAULT_GRID_SIZE,
  DIFFICULTY_PRESETS,
  DIRECTION_VECTORS,
  OPPOSITE_DIRECTION,
  type Direction,
  type FoodItem,
  type GameConfig,
  type GameState,
  type Point,
} from "../types/game";

const MAX_INPUT_QUEUE = 2;

function normalizeConfig(config?: Partial<GameConfig>): GameConfig {
  return {
    gridSize: Math.max(5, config?.gridSize ?? DEFAULT_GRID_SIZE),
    difficulty: config?.difficulty ?? "classic",
    wallMode: config?.wallMode ?? "classic",
  };
}

/**
 * Finds a random unoccupied cell on the grid for food placement.
 * Returns null when the snake occupies the entire board.
 */
export function spawnFood(
  snake: readonly Point[],
  gridSize: number,
  rng: () => number = Math.random,
): FoodItem | null {
  const occupied = new Set(snake.map((seg) => `${seg.x},${seg.y}`));
  const emptyCells: Point[] = [];

  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      if (!occupied.has(`${x},${y}`)) {
        emptyCells.push({ x, y });
      }
    }
  }

  if (emptyCells.length === 0) {
    return null;
  }

  const rawIndex = Math.floor(rng() * emptyCells.length);
  const clampedIndex = Math.min(Math.max(0, rawIndex), emptyCells.length - 1);
  const cell = emptyCells[clampedIndex];
  if (!cell) {
    return null;
  }

  return { x: cell.x, y: cell.y, type: "berry" };
}

/**
 * Creates a fresh initial game state with a centered 3-segment snake moving RIGHT.
 */
export function createInitialState(
  partialConfig?: Partial<GameConfig>,
  rng: () => number = Math.random,
): GameState {
  const config = normalizeConfig(partialConfig);
  const centerY = Math.floor(config.gridSize / 2);
  const headX = Math.floor(config.gridSize / 2);

  const snake: Point[] = [
    { x: headX, y: centerY },
    { x: headX - 1, y: centerY },
    { x: headX - 2, y: centerY },
  ];

  const preset = DIFFICULTY_PRESETS[config.difficulty];
  const food = spawnFood(snake, config.gridSize, rng);

  return {
    config,
    snake,
    direction: "RIGHT",
    inputQueue: [],
    food,
    score: 0,
    level: 1,
    tickIntervalMs: preset.baseIntervalMs,
    status: "idle",
  };
}

/**
 * Buffers up to two directional turns while preventing duplicate or 180-degree reversals.
 */
export function queueDirection(state: GameState, nextDir: Direction): GameState {
  if (state.inputQueue.length >= MAX_INPUT_QUEUE) {
    return state;
  }

  const lastDir =
    state.inputQueue.length > 0
      ? state.inputQueue[state.inputQueue.length - 1]!
      : state.direction;

  if (nextDir === lastDir || OPPOSITE_DIRECTION[nextDir] === lastDir) {
    return state;
  }

  return {
    ...state,
    inputQueue: [...state.inputQueue, nextDir],
  };
}

/**
 * Advances the game simulation by one tick when status is "running".
 */
export function stepGame(
  state: GameState,
  rng: () => number = Math.random,
): GameState {
  if (state.status !== "running") {
    return state;
  }

  const [queuedDir, ...remainingQueue] = state.inputQueue;
  const activeDirection = queuedDir ?? state.direction;
  const vector = DIRECTION_VECTORS[activeDirection];
  const head = state.snake[0];

  if (!head) {
    return { ...state, status: "gameover" };
  }

  const { gridSize, wallMode, difficulty } = state.config;
  let nextX = head.x + vector.x;
  let nextY = head.y + vector.y;

  if (wallMode === "wrap") {
    nextX = (nextX + gridSize) % gridSize;
    nextY = (nextY + gridSize) % gridSize;
  } else if (nextX < 0 || nextX >= gridSize || nextY < 0 || nextY >= gridSize) {
    return {
      ...state,
      direction: activeDirection,
      inputQueue: remainingQueue,
      status: "gameover",
    };
  }

  const nextHead: Point = { x: nextX, y: nextY };
  const ateFood =
    state.food !== null && nextHead.x === state.food.x && nextHead.y === state.food.y;

  // Tail vacates on non-growth ticks, so moving onto the current tail cell is legal.
  const collisionBody = ateFood ? state.snake : state.snake.slice(0, -1);
  const hitSelf = collisionBody.some(
    (segment) => segment.x === nextHead.x && segment.y === nextHead.y,
  );

  if (hitSelf) {
    return {
      ...state,
      direction: activeDirection,
      inputQueue: remainingQueue,
      status: "gameover",
    };
  }

  const nextSnake: Point[] = [
    nextHead,
    ...(ateFood ? state.snake : state.snake.slice(0, -1)),
  ];

  if (!ateFood) {
    return {
      ...state,
      snake: nextSnake,
      direction: activeDirection,
      inputQueue: remainingQueue,
    };
  }

  const nextScore = state.score + 1;
  const nextLevel = Math.floor(nextScore / 5) + 1;
  const preset = DIFFICULTY_PRESETS[difficulty];
  const nextIntervalMs = Math.max(
    preset.minIntervalMs,
    preset.baseIntervalMs - nextScore * preset.stepReductionMs,
  );
  const nextFood = spawnFood(nextSnake, gridSize, rng);

  return {
    ...state,
    snake: nextSnake,
    direction: activeDirection,
    inputQueue: remainingQueue,
    food: nextFood,
    score: nextScore,
    level: nextLevel,
    tickIntervalMs: nextIntervalMs,
    status: nextFood === null ? "won" : "running",
  };
}
