import { describe, expect, it, vi } from "vitest";
import { createInitialState, createMultiGameState } from "../src/engine/snakeEngine";
import { CanvasRenderer } from "../src/renderer/canvasRenderer";

function createMockCanvas() {
  const fillStyles: string[] = [];
  let currentFillStyle = "";
  const ctx = {
    set fillStyle(value: string) {
      currentFillStyle = value;
      fillStyles.push(value);
    },
    get fillStyle() {
      return currentFillStyle;
    },
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "start",
    setTransform: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
  } as unknown as CanvasRenderingContext2D;

  const canvas = {
    width: 0,
    height: 0,
    style: { width: "", height: "" },
    getContext: vi.fn(() => ctx),
  } as unknown as HTMLCanvasElement;

  return { canvas, ctx, fillStyles };
}

describe("CanvasRenderer", () => {
  it("scales backing store and transform on resize", () => {
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasRenderer(canvas, 500, ctx);

    renderer.resize(400, 2);
    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(800);
    expect(canvas.style.width).toBe("400px");
    expect(canvas.style.height).toBe("400px");
    expect(ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
  });

  it("draws checkerboard board cells and single-player state", () => {
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasRenderer(canvas, 200, ctx);

    renderer.drawBoard(4);
    expect(ctx.fillRect).toHaveBeenCalledTimes(17);

    const single = createInitialState({ gridSize: 10 }, () => 0);
    renderer.render(single, 1000);
    expect(ctx.arc).toHaveBeenCalled();
  });

  it("renders multi-snake distinct color palettes, player labels, and body-drop loot", () => {
    const { canvas, ctx, fillStyles } = createMockCanvas();
    const renderer = new CanvasRenderer(canvas, 520, ctx);

    const base = createMultiGameState(
      { gridSize: 20 },
      [
        { id: "p1", name: "Pika", isBot: false },
        { id: "p2", name: "Flame", isBot: true },
      ],
      "bots",
      () => 0,
    );

    const state = {
      ...base,
      foods: [
        ...base.foods,
        { x: 5, y: 5, type: "loot" as const, value: 1, color: "#38bdf8" },
      ],
    };

    renderer.render(state, 500);
    expect(fillStyles).toContain(state.snakes[0]!.color.primary);
    expect(fillStyles).toContain(state.snakes[1]!.color.primary);
    expect(fillStyles).toContain("#38bdf8");
    expect(ctx.fillText).toHaveBeenCalledWith("Pika", expect.any(Number), expect.any(Number));
    expect(ctx.fillText).toHaveBeenCalledWith("Flame", expect.any(Number), expect.any(Number));
  });
});
