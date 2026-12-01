import { describe, expect, it, vi } from "vitest";
import { createInitialState } from "../src/engine/snakeEngine";
import { CanvasRenderer } from "../src/renderer/canvasRenderer";

function createMockCanvas() {
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    setTransform: vi.fn(),
    fillRect: vi.fn(),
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

  return { canvas, ctx };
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

  it("draws checkerboard board cells", () => {
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasRenderer(canvas, 200, ctx);

    renderer.drawBoard(4);
    // 1 background clear + 16 cells
    expect(ctx.fillRect).toHaveBeenCalledTimes(17);
  });

  it("draws food and snake layers during render", () => {
    const { canvas, ctx } = createMockCanvas();
    const renderer = new CanvasRenderer(canvas, 400, ctx);
    const state = createInitialState({ gridSize: 10 }, () => 0);

    renderer.render(state, 1000);
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(ctx.arc).toHaveBeenCalled();
    expect(ctx.translate).toHaveBeenCalledTimes(1);
  });
});
