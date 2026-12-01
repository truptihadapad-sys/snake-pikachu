import {
  DEFAULT_GRID_SIZE,
  DIFFICULTY_PRESETS,
  DIRECTION_VECTORS,
  MULTIPLAYER_GRID_SIZE,
  OPPOSITE_DIRECTION,
  SNAKE_PALETTES,
  type Direction,
  type FoodItem,
  type GameConfig,
  type GameMode,
  type GameState,
  type GameStatus,
  type MultiGameState,
  type PlayerSpec,
  type Point,
  type SnakePlayer,
  type WallMode,
} from "../types/game";

const MAX_INPUT_QUEUE = 2;
const ALL_DIRECTIONS: readonly Direction[] = ["UP", "DOWN", "LEFT", "RIGHT"];

function keyOf(pt: Point): string {
  return `${pt.x},${pt.y}`;
}

function normalizeConfig(
  config?: Partial<GameConfig>,
  defaultGridSize = DEFAULT_GRID_SIZE,
): GameConfig {
  return {
    gridSize: Math.max(5, config?.gridSize ?? defaultGridSize),
    difficulty: config?.difficulty ?? "classic",
    wallMode: config?.wallMode ?? "classic",
  };
}

function appendTurn(
  inputQueue: readonly Direction[],
  currentDir: Direction,
  nextDir: Direction,
): readonly Direction[] | null {
  if (inputQueue.length >= MAX_INPUT_QUEUE) {
    return null;
  }
  const lastDir =
    inputQueue.length > 0 ? inputQueue[inputQueue.length - 1]! : currentDir;
  if (nextDir === lastDir || OPPOSITE_DIRECTION[nextDir] === lastDir) {
    return null;
  }
  return [...inputQueue, nextDir];
}

function stepCoordinate(
  head: Point,
  dir: Direction,
  gridSize: number,
  wallMode: WallMode,
): Point | null {
  const vec = DIRECTION_VECTORS[dir];
  let nextX = head.x + vec.x;
  let nextY = head.y + vec.y;

  if (wallMode === "wrap") {
    nextX = (nextX + gridSize) % gridSize;
    nextY = (nextY + gridSize) % gridSize;
    return { x: nextX, y: nextY };
  }

  if (nextX < 0 || nextX >= gridSize || nextY < 0 || nextY >= gridSize) {
    return null;
  }
  return { x: nextX, y: nextY };
}

function pickFreeCell(
  occupied: ReadonlySet<string>,
  gridSize: number,
  rng: () => number,
): Point | null {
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
  return emptyCells[clampedIndex] ?? null;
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
  const occupied = new Set(snake.map(keyOf));
  const cell = pickFreeCell(occupied, gridSize, rng);
  return cell ? { x: cell.x, y: cell.y, type: "berry", value: 1 } : null;
}

/**
 * Creates a single-player initial game state with a centered 3-segment snake moving RIGHT.
 */
export function createInitialState(
  partialConfig?: Partial<GameConfig>,
  rng: () => number = Math.random,
): GameState {
  const config = normalizeConfig(partialConfig, DEFAULT_GRID_SIZE);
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
  const updated = appendTurn(state.inputQueue, state.direction, nextDir);
  return updated ? { ...state, inputQueue: updated } : state;
}

/**
 * Advances single-player simulation by one tick when status is "running".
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
  const head = state.snake[0];
  if (!head) {
    return { ...state, status: "gameover" };
  }

  const nextHead = stepCoordinate(
    head,
    activeDirection,
    state.config.gridSize,
    state.config.wallMode,
  );
  if (!nextHead) {
    return {
      ...state,
      direction: activeDirection,
      inputQueue: remainingQueue,
      status: "gameover",
    };
  }

  const ateFood =
    state.food !== null && nextHead.x === state.food.x && nextHead.y === state.food.y;
  const collisionBody = ateFood ? state.snake : state.snake.slice(0, -1);
  if (collisionBody.some((seg) => seg.x === nextHead.x && seg.y === nextHead.y)) {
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
  const preset = DIFFICULTY_PRESETS[state.config.difficulty];
  const nextIntervalMs = Math.max(
    preset.minIntervalMs,
    preset.baseIntervalMs - nextScore * preset.stepReductionMs,
  );
  const nextFood = spawnFood(nextSnake, state.config.gridSize, rng);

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

function buildSpawn(
  index: number,
  gridSize: number,
): { segments: Point[]; direction: Direction } {
  const margin = 4;
  const mid = Math.floor(gridSize / 2);
  const high = gridSize - 1 - margin;

  switch (index % 6) {
    case 0:
      return {
        direction: "RIGHT",
        segments: [
          { x: margin, y: margin },
          { x: margin - 1, y: margin },
          { x: margin - 2, y: margin },
        ],
      };
    case 1:
      return {
        direction: "LEFT",
        segments: [
          { x: high, y: high },
          { x: high + 1, y: high },
          { x: high + 2, y: high },
        ],
      };
    case 2:
      return {
        direction: "DOWN",
        segments: [
          { x: high, y: margin },
          { x: high, y: margin - 1 },
          { x: high, y: margin - 2 },
        ],
      };
    case 3:
      return {
        direction: "UP",
        segments: [
          { x: margin, y: high },
          { x: margin, y: high + 1 },
          { x: margin, y: high + 2 },
        ],
      };
    case 4:
      return {
        direction: "DOWN",
        segments: [
          { x: mid, y: margin },
          { x: mid, y: margin - 1 },
          { x: mid, y: margin - 2 },
        ],
      };
    default:
      return {
        direction: "UP",
        segments: [
          { x: mid, y: high },
          { x: mid, y: high + 1 },
          { x: mid, y: high + 2 },
        ],
      };
  }
}

function replenishBerries(
  occupied: Set<string>,
  existingFoods: FoodItem[],
  targetCount: number,
  gridSize: number,
  rng: () => number,
): FoodItem[] {
  const foods = [...existingFoods];
  for (const food of foods) {
    occupied.add(keyOf(food));
  }
  while (foods.length < targetCount) {
    const cell = pickFreeCell(occupied, gridSize, rng);
    if (!cell) {
      break;
    }
    occupied.add(keyOf(cell));
    foods.push({ x: cell.x, y: cell.y, type: "berry", value: 1 });
  }
  return foods;
}

/**
 * Creates a multi-snake game state with distinct spawn coordinates and unique color palettes.
 */
export function createMultiGameState(
  partialConfig: Partial<GameConfig> | undefined,
  players: readonly PlayerSpec[],
  mode: GameMode = "bots",
  rng: () => number = Math.random,
): MultiGameState {
  const config = normalizeConfig(partialConfig, MULTIPLAYER_GRID_SIZE);
  const preset = DIFFICULTY_PRESETS[config.difficulty];
  const snakes: SnakePlayer[] = players.map((player, index) => {
    const palette =
      SNAKE_PALETTES[(player.paletteIndex ?? index) % SNAKE_PALETTES.length]!;
    const spawn = buildSpawn(index, config.gridSize);
    return {
      id: player.id,
      name: player.name,
      isBot: player.isBot,
      alive: true,
      color: palette,
      segments: spawn.segments,
      direction: spawn.direction,
      inputQueue: [],
      score: 0,
    };
  });

  const occupied = new Set<string>();
  for (const snake of snakes) {
    for (const seg of snake.segments) {
      occupied.add(keyOf(seg));
    }
  }

  const targetFoods = Math.max(2, snakes.length);
  const foods = replenishBerries(occupied, [], targetFoods, config.gridSize, rng);

  return {
    config,
    mode,
    snakes,
    foods,
    status: "idle",
    winnerId: null,
    tickIntervalMs: preset.baseIntervalMs,
    tickCount: 0,
  };
}

/**
 * Buffers a directional turn for a specific alive snake in a multiplayer match.
 */
export function queuePlayerDirection(
  state: MultiGameState,
  playerId: string,
  nextDir: Direction,
): MultiGameState {
  let changed = false;
  const snakes = state.snakes.map((snake) => {
    if (snake.id !== playerId || !snake.alive) {
      return snake;
    }
    const updated = appendTurn(snake.inputQueue, snake.direction, nextDir);
    if (!updated) {
      return snake;
    }
    changed = true;
    return { ...snake, inputQueue: updated };
  });

  return changed ? { ...state, snakes } : state;
}

/**
 * Converts a defeated snake's body segments into edible loot food pellets.
 */
export function spawnFoodFromBody(
  deadSnake: SnakePlayer,
  occupied: ReadonlySet<string>,
  gridSize: number,
): FoodItem[] {
  const dropped: FoodItem[] = [];
  const seen = new Set<string>(occupied);

  for (const seg of deadSnake.segments) {
    if (seg.x < 0 || seg.x >= gridSize || seg.y < 0 || seg.y >= gridSize) {
      continue;
    }
    const k = keyOf(seg);
    if (seen.has(k)) {
      continue;
    }
    seen.add(k);
    dropped.push({
      x: seg.x,
      y: seg.y,
      type: "loot",
      value: 1,
      color: deadSnake.color.primary,
    });
  }

  return dropped;
}

function torusDistance(a: Point, b: Point, gridSize: number, wrap: boolean): number {
  let dx = Math.abs(a.x - b.x);
  let dy = Math.abs(a.y - b.y);
  if (wrap) {
    dx = Math.min(dx, gridSize - dx);
    dy = Math.min(dy, gridSize - dy);
  }
  return dx + dy;
}

/**
 * Chooses a safe next direction for an AI bot, steering toward the nearest food.
 */
export function computeBotDirection(
  state: MultiGameState,
  botId: string,
): Direction {
  const bot = state.snakes.find((s) => s.id === botId);
  if (!bot || !bot.alive || !bot.segments[0]) {
    return "RIGHT";
  }

  const head = bot.segments[0];
  const { gridSize, wallMode } = state.config;
  const blocked = new Set<string>();

  for (const snake of state.snakes) {
    if (!snake.alive) {
      continue;
    }
    for (const seg of snake.segments) {
      blocked.add(keyOf(seg));
    }
  }

  const candidates = ALL_DIRECTIONS.filter(
    (dir) => OPPOSITE_DIRECTION[dir] !== bot.direction,
  );

  const safeDirs: { dir: Direction; nextHead: Point }[] = [];
  for (const dir of candidates) {
    const nextHead = stepCoordinate(head, dir, gridSize, wallMode);
    if (nextHead && !blocked.has(keyOf(nextHead))) {
      safeDirs.push({ dir, nextHead });
    }
  }

  if (safeDirs.length === 0) {
    return bot.direction;
  }

  if (state.foods.length === 0) {
    return safeDirs[0]!.dir;
  }

  let bestDir = safeDirs[0]!.dir;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const candidate of safeDirs) {
    for (const food of state.foods) {
      const dist = torusDistance(
        candidate.nextHead,
        food,
        gridSize,
        wallMode === "wrap",
      );
      if (dist < bestDist) {
        bestDist = dist;
        bestDir = candidate.dir;
      }
    }
  }

  return bestDir;
}

/**
 * Advances a multi-snake match by one simultaneous tick, handling body collisions and loot drops.
 */
export function stepMultiGame(
  state: MultiGameState,
  rng: () => number = Math.random,
): MultiGameState {
  if (state.status !== "running") {
    return state;
  }

  const { gridSize, wallMode, difficulty } = state.config;
  const foodByKey = new Map<string, FoodItem>();
  for (const food of state.foods) {
    foodByKey.set(keyOf(food), food);
  }

  interface PendingMove {
    snake: SnakePlayer;
    activeDir: Direction;
    remainingQueue: readonly Direction[];
    nextHead: Point | null;
    eatenFood: FoodItem | null;
  }

  const moves = new Map<string, PendingMove>();
  const headTargets = new Map<string, string[]>();

  for (const snake of state.snakes) {
    if (!snake.alive || !snake.segments[0]) {
      continue;
    }
    const [queuedDir, ...remainingQueue] = snake.inputQueue;
    const activeDir = queuedDir ?? snake.direction;
    const nextHead = stepCoordinate(snake.segments[0], activeDir, gridSize, wallMode);
    const eatenFood = nextHead ? (foodByKey.get(keyOf(nextHead)) ?? null) : null;

    moves.set(snake.id, {
      snake,
      activeDir,
      remainingQueue,
      nextHead,
      eatenFood,
    });

    if (nextHead) {
      const k = keyOf(nextHead);
      const list = headTargets.get(k) ?? [];
      list.push(snake.id);
      headTargets.set(k, list);
    }
  }

  const deadIds = new Set<string>();

  for (const [id, move] of moves) {
    if (!move.nextHead) {
      deadIds.add(id);
      continue;
    }

    const targetKey = keyOf(move.nextHead);
    // Head-to-head into same cell eliminates all colliding snakes
    if ((headTargets.get(targetKey)?.length ?? 0) > 1) {
      deadIds.add(id);
      continue;
    }

    // Check collisions against all alive snakes' bodies & head-swaps
    for (const [otherId, otherMove] of moves) {
      const other = otherMove.snake;
      const otherHead = other.segments[0];
      if (
        otherId !== id &&
        otherHead &&
        otherMove.nextHead &&
        move.nextHead.x === otherHead.x &&
        move.nextHead.y === otherHead.y &&
        otherMove.nextHead.x === move.snake.segments[0]!.x &&
        otherMove.nextHead.y === move.snake.segments[0]!.y
      ) {
        deadIds.add(id);
        break;
      }

      const body = otherMove.eatenFood
        ? other.segments
        : other.segments.slice(0, -1);
      if (body.some((seg) => seg.x === move.nextHead!.x && seg.y === move.nextHead!.y)) {
        deadIds.add(id);
        break;
      }
    }
  }

  const consumedKeys = new Set<string>();
  const nextSnakes: SnakePlayer[] = state.snakes.map((snake) => {
    if (!snake.alive) {
      return snake;
    }
    const move = moves.get(snake.id);
    if (!move) {
      return snake;
    }
    if (deadIds.has(snake.id) || !move.nextHead) {
      return {
        ...snake,
        alive: false,
        direction: move.activeDir,
        inputQueue: move.remainingQueue,
      };
    }

    const nextSegments: Point[] = [
      move.nextHead,
      ...(move.eatenFood ? snake.segments : snake.segments.slice(0, -1)),
    ];
    if (move.eatenFood) {
      consumedKeys.add(keyOf(move.nextHead));
    }

    return {
      ...snake,
      segments: nextSegments,
      direction: move.activeDir,
      inputQueue: move.remainingQueue,
      score: snake.score + (move.eatenFood?.value ?? 0),
    };
  });

  const survivingOccupied = new Set<string>();
  for (const snake of nextSnakes) {
    if (snake.alive) {
      for (const seg of snake.segments) {
        survivingOccupied.add(keyOf(seg));
      }
    }
  }

  let nextFoods: FoodItem[] = state.foods.filter(
    (food) => !consumedKeys.has(keyOf(food)),
  );

  const occupiedWithFood = new Set<string>(survivingOccupied);
  for (const food of nextFoods) {
    occupiedWithFood.add(keyOf(food));
  }

  // Drop food along each newly defeated snake's body
  for (const deadId of deadIds) {
    const deadSnake = state.snakes.find((s) => s.id === deadId);
    if (!deadSnake) {
      continue;
    }
    const dropped = spawnFoodFromBody(deadSnake, occupiedWithFood, gridSize);
    for (const item of dropped) {
      occupiedWithFood.add(keyOf(item));
    }
    nextFoods = [...nextFoods, ...dropped];
  }

  const targetFoods = Math.max(2, state.snakes.length);
  nextFoods = replenishBerries(
    occupiedWithFood,
    nextFoods,
    targetFoods,
    gridSize,
    rng,
  );

  const aliveSnakes = nextSnakes.filter((s) => s.alive);
  const maxScore = nextSnakes.reduce((m, s) => Math.max(m, s.score), 0);
  const preset = DIFFICULTY_PRESETS[difficulty];
  const nextIntervalMs = Math.max(
    preset.minIntervalMs,
    preset.baseIntervalMs - maxScore * preset.stepReductionMs,
  );

  let nextStatus: GameStatus = state.status;
  let winnerId: string | null = state.winnerId;

  if (state.snakes.length > 1) {
    if (aliveSnakes.length === 1) {
      nextStatus = "won";
      winnerId = aliveSnakes[0]!.id;
    } else if (aliveSnakes.length === 0) {
      nextStatus = "gameover";
      winnerId = null;
    }
  } else if (aliveSnakes.length === 0) {
    nextStatus = "gameover";
  }

  return {
    ...state,
    snakes: nextSnakes,
    foods: nextFoods,
    status: nextStatus,
    winnerId,
    tickIntervalMs: nextIntervalMs,
    tickCount: state.tickCount + 1,
  };
}
