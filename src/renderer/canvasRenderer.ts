import type { Direction, FoodItem, GameState, Point } from "../types/game";

/**
 * High-DPI HTML5 2D Canvas renderer for the Pikachu-themed Snake arena.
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
        this.ctx.fillRect(
          x * cellSize,
          y * cellSize,
          cellSize,
          cellSize,
        );
      }
    }
  }

  /**
   * Draws a pulsing Pokeball-style berry target on the board.
   */
  public drawFood(food: FoodItem, gridSize: number, timestampMs = 0): void {
    const cellSize = this.logicalSize / gridSize;
    const cx = (food.x + 0.5) * cellSize;
    const cy = (food.y + 0.5) * cellSize;
    const pulse = 1 + Math.sin(timestampMs / 180) * 0.08;
    const radius = cellSize * 0.36 * pulse;

    this.ctx.save();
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
   * Draws the Pikachu-styled snake segments, lightning tail tip, and directional head.
   */
  public drawSnake(
    snake: readonly Point[],
    direction: Direction,
    gridSize: number,
  ): void {
    const cellSize = this.logicalSize / gridSize;

    // Draw from tail to head so the head overlaps cleanly
    for (let i = snake.length - 1; i >= 0; i -= 1) {
      const seg = snake[i];
      if (!seg) {
        continue;
      }

      const x = seg.x * cellSize;
      const y = seg.y * cellSize;

      if (i === 0) {
        this.drawHead(x, y, cellSize, direction);
      } else if (i === snake.length - 1) {
        this.drawTail(x, y, cellSize);
      } else {
        this.drawBodySegment(x, y, cellSize, i);
      }
    }
  }

  /**
   * Renders a complete frame for the current GameState.
   */
  public render(state: GameState, timestampMs = 0): void {
    const { gridSize } = state.config;
    this.drawBoard(gridSize);
    if (state.food) {
      this.drawFood(state.food, gridSize, timestampMs);
    }
    this.drawSnake(state.snake, state.direction, gridSize);
  }

  private drawBodySegment(
    x: number,
    y: number,
    cellSize: number,
    index: number,
  ): void {
    const pad = cellSize * 0.08;
    const size = cellSize - pad * 2;
    this.ctx.fillStyle = index % 2 === 0 ? "#facc15" : "#eab308";
    this.ctx.fillRect(x + pad, y + pad, size, size);

    // Subtle brown Pikachu back stripe
    this.ctx.fillStyle = "#92400e";
    this.ctx.fillRect(
      x + cellSize * 0.32,
      y + cellSize * 0.38,
      cellSize * 0.36,
      cellSize * 0.24,
    );
  }

  private drawTail(x: number, y: number, cellSize: number): void {
    this.ctx.fillStyle = "#f59e0b";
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

    // Rounded yellow head
    const r = cellSize * 0.44;
    this.ctx.fillStyle = "#fde047";
    this.ctx.beginPath();
    this.ctx.arc(0, 0, r, 0, Math.PI * 2);
    this.ctx.fill();

    // Ears with dark tips
    this.ctx.fillStyle = "#1e293b";
    this.ctx.beginPath();
    this.ctx.arc(-r * 0.45, -r * 0.85, r * 0.22, 0, Math.PI * 2);
    this.ctx.arc(-r * 0.45, r * 0.85, r * 0.22, 0, Math.PI * 2);
    this.ctx.fill();

    // Eyes facing forward (+X in local rotated coordinates)
    this.ctx.fillStyle = "#0f172a";
    this.ctx.beginPath();
    this.ctx.arc(r * 0.35, -r * 0.32, r * 0.14, 0, Math.PI * 2);
    this.ctx.arc(r * 0.35, r * 0.32, r * 0.14, 0, Math.PI * 2);
    this.ctx.fill();

    // Crimson electric cheeks
    this.ctx.fillStyle = "#ef4444";
    this.ctx.beginPath();
    this.ctx.arc(r * 0.05, -r * 0.55, r * 0.18, 0, Math.PI * 2);
    this.ctx.arc(r * 0.05, r * 0.55, r * 0.18, 0, Math.PI * 2);
    this.ctx.fill();

    this.ctx.restore();
  }
}
