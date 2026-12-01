import {
  SNAKE_PALETTES,
  type Direction,
  type FoodItem,
  type GameState,
  type MultiGameState,
  type Point,
  type SnakeColorPalette,
} from "../types/game";

/**
 * High-DPI HTML5 2D Canvas renderer supporting single and multi-snake colored arenas.
 */
export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private logicalSize: number;

  constructor(
    canvas: HTMLCanvasElement,
    logicalSize = 520,
    customCtx?: CanvasRenderingContext2D | null,
  ) {
    this.canvas = canvas;
    this.logicalSize = logicalSize;
    const context = customCtx ?? canvas.getContext("2d");
    if (!context) {
      throw new Error("2D canvas context is unavailable.");
    }
    this.ctx = context;
  }

  /**
   * Scales the canvas backing store by devicePixelRatio for crisp rendering.
   */
  public resize(logicalSize: number, dpr = 1): void {
    const safeSize = Math.max(100, logicalSize);
    const safeDpr = Math.max(1, dpr);
    this.logicalSize = safeSize;

    this.canvas.width = Math.round(safeSize * safeDpr);
    this.canvas.height = Math.round(safeSize * safeDpr);
    if (this.canvas.style) {
      this.canvas.style.width = `${safeSize}px`;
      this.canvas.style.height = `${safeSize}px`;
    }
    this.ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
  }

  /**
   * Draws the dark electric checkerboard arena.
   */
  public drawBoard(gridSize: number): void {
    const cellSize = this.logicalSize / gridSize;
    this.ctx.fillStyle = "#0f172a";
    this.ctx.fillRect(0, 0, this.logicalSize, this.logicalSize);

    for (let y = 0; y < gridSize; y += 1) {
      for (let x = 0; x < gridSize; x += 1) {
        this.ctx.fillStyle = (x + y) % 2 === 0 ? "#111c33" : "#15223d";
        this.ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
      }
    }
  }

  /**
   * Draws either a standard Pokeball berry or glowing dead-snake loot orb.
   */
  public drawFood(food: FoodItem, gridSize: number, timestampMs = 0): void {
    const cellSize = this.logicalSize / gridSize;
    const cx = (food.x + 0.5) * cellSize;
    const cy = (food.y + 0.5) * cellSize;
    const pulse = 1 + Math.sin(timestampMs / 180) * 0.08;

    this.ctx.save();
    if (food.type === "loot") {
      const radius = cellSize * 0.3 * pulse;
      const orbColor = food.color ?? "#facc15";
      this.ctx.fillStyle = orbColor;
      this.ctx.beginPath();
      this.ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      this.ctx.fill();

      this.ctx.strokeStyle = "#f8fafc";
      this.ctx.lineWidth = Math.max(1, cellSize * 0.07);
      this.ctx.beginPath();
      this.ctx.arc(cx, cy, radius * 0.52, 0, Math.PI * 2);
      this.ctx.stroke();
      this.ctx.restore();
      return;
    }

    const radius = cellSize * 0.36 * pulse;
    // Red upper half
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, radius, Math.PI, 0);
    this.ctx.closePath();
    this.ctx.fillStyle = "#ef4444";
    this.ctx.fill();

    // White lower half
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, radius, 0, Math.PI);
    this.ctx.closePath();
    this.ctx.fillStyle = "#f8fafc";
    this.ctx.fill();

    // Center divider & button
    this.ctx.strokeStyle = "#0f172a";
    this.ctx.lineWidth = Math.max(1.5, cellSize * 0.08);
    this.ctx.beginPath();
    this.ctx.moveTo(cx - radius, cy);
    this.ctx.lineTo(cx + radius, cy);
    this.ctx.stroke();

    this.ctx.beginPath();
    this.ctx.arc(cx, cy, radius * 0.3, 0, Math.PI * 2);
    this.ctx.fillStyle = "#facc15";
    this.ctx.fill();
    this.ctx.stroke();
    this.ctx.restore();
  }

  /**
   * Draws a snake with the given color palette, directional head, and optional label.
   */
  public drawSnake(
    snake: readonly Point[],
    direction: Direction,
    gridSize: number,
    palette: SnakeColorPalette = SNAKE_PALETTES[0]!,
    label?: string,
  ): void {
    const cellSize = this.logicalSize / gridSize;

    for (let i = snake.length - 1; i >= 0; i -= 1) {
      const seg = snake[i];
      if (!seg) {
        continue;
      }

      const x = seg.x * cellSize;
      const y = seg.y * cellSize;

      if (i === 0) {
        this.drawHead(x, y, cellSize, direction, palette);
        if (label) {
          this.drawLabel(x + cellSize / 2, y - 3, label, cellSize);
        }
      } else if (i === snake.length - 1) {
        this.drawTail(x, y, cellSize, palette);
      } else {
        this.drawBodySegment(x, y, cellSize, i, palette);
      }
    }
  }

  /**
   * Renders a complete frame for either a single-player GameState or MultiGameState.
   */
  public render(state: GameState | MultiGameState, timestampMs = 0): void {
    const { gridSize } = state.config;
    this.drawBoard(gridSize);

    if ("snakes" in state) {
      for (const food of state.foods) {
        this.drawFood(food, gridSize, timestampMs);
      }
      for (const snake of state.snakes) {
        if (snake.alive) {
          this.drawSnake(
            snake.segments,
            snake.direction,
            gridSize,
            snake.color,
            snake.name,
          );
        }
      }
      return;
    }

    if (state.food) {
      this.drawFood(state.food, gridSize, timestampMs);
    }
    this.drawSnake(state.snake, state.direction, gridSize, SNAKE_PALETTES[0]!);
  }

  private drawBodySegment(
    x: number,
    y: number,
    cellSize: number,
    index: number,
    palette: SnakeColorPalette,
  ): void {
    const pad = cellSize * 0.08;
    const size = cellSize - pad * 2;
    this.ctx.fillStyle = index % 2 === 0 ? palette.primary : palette.secondary;
    this.ctx.fillRect(x + pad, y + pad, size, size);

    this.ctx.fillStyle = palette.stripe;
    this.ctx.fillRect(
      x + cellSize * 0.32,
      y + cellSize * 0.38,
      cellSize * 0.36,
      cellSize * 0.24,
    );
  }

  private drawTail(
    x: number,
    y: number,
    cellSize: number,
    palette: SnakeColorPalette,
  ): void {
    this.ctx.fillStyle = palette.secondary;
    this.ctx.beginPath();
    this.ctx.moveTo(x + cellSize * 0.2, y + cellSize * 0.75);
    this.ctx.lineTo(x + cellSize * 0.5, y + cellSize * 0.2);
    this.ctx.lineTo(x + cellSize * 0.8, y + cellSize * 0.5);
    this.ctx.lineTo(x + cellSize * 0.45, y + cellSize * 0.85);
    this.ctx.closePath();
    this.ctx.fill();
  }

  private drawHead(
    x: number,
    y: number,
    cellSize: number,
    direction: Direction,
    palette: SnakeColorPalette,
  ): void {
    const cx = x + cellSize / 2;
    const cy = y + cellSize / 2;
    const angle =
      direction === "RIGHT"
        ? 0
        : direction === "DOWN"
          ? Math.PI / 2
          : direction === "LEFT"
            ? Math.PI
            : -Math.PI / 2;

    this.ctx.save();
    this.ctx.translate(cx, cy);
    this.ctx.rotate(angle);

    const r = cellSize * 0.44;
    this.ctx.fillStyle = palette.primary;
    this.ctx.beginPath();
    this.ctx.arc(0, 0, r, 0, Math.PI * 2);
    this.ctx.fill();

    // Ears with dark tips
    this.ctx.fillStyle = "#1e293b";
    this.ctx.beginPath();
    this.ctx.arc(-r * 0.45, -r * 0.85, r * 0.22, 0, Math.PI * 2);
    this.ctx.arc(-r * 0.45, r * 0.85, r * 0.22, 0, Math.PI * 2);
    this.ctx.fill();

    // Eyes
    this.ctx.fillStyle = "#0f172a";
    this.ctx.beginPath();
    this.ctx.arc(r * 0.35, -r * 0.32, r * 0.14, 0, Math.PI * 2);
    this.ctx.arc(r * 0.35, r * 0.32, r * 0.14, 0, Math.PI * 2);
    this.ctx.fill();

    // Accent cheeks
    this.ctx.fillStyle = palette.accent;
    this.ctx.beginPath();
    this.ctx.arc(r * 0.05, -r * 0.55, r * 0.18, 0, Math.PI * 2);
    this.ctx.arc(r * 0.05, r * 0.55, r * 0.18, 0, Math.PI * 2);
    this.ctx.fill();

    this.ctx.restore();
  }

  private drawLabel(
    cx: number,
    topY: number,
    label: string,
    cellSize: number,
  ): void {
    this.ctx.save();
    this.ctx.font = `600 ${Math.max(9, Math.round(cellSize * 0.48))}px system-ui, sans-serif`;
    this.ctx.textAlign = "center";
    this.ctx.fillStyle = "#f8fafc";
    this.ctx.fillText(label, cx, Math.max(10, topY));
    this.ctx.restore();
  }
}
