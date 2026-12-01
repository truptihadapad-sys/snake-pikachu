// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CanvasRenderer } from "../src/renderer/canvasRenderer";
import { AudioService } from "../src/services/audio";
import { GameController, type ControllerElements } from "../src/ui/controller";

function buildDom(): ControllerElements {
  document.body.innerHTML = `
    <span id="score-value">0</span>
    <span id="highscore-value">0</span>
    <span id="level-value">1</span>
    <button id="mute-btn" type="button">Sound: On</button>
    <canvas id="game-canvas" width="520" height="520"></canvas>
    <div id="overlay" class="overlay">
      <h2 id="overlay-title"></h2>
      <p id="overlay-subtitle"></p>
      <select id="difficulty-select">
        <option value="chill">Chill</option>
        <option value="classic" selected>Classic</option>
        <option value="turbo">Turbo</option>
      </select>
      <select id="wall-mode-select">
        <option value="classic" selected>Classic</option>
        <option value="wrap">Wrap</option>
      </select>
      <button id="primary-action-btn" type="button">Start Game</button>
    </div>
    <button class="dpad-btn" data-dir="UP">▲</button>
  `;

  return {
    canvas: document.getElementById("game-canvas") as HTMLCanvasElement,
    scoreValue: document.getElementById("score-value")!,
    highScoreValue: document.getElementById("highscore-value")!,
    levelValue: document.getElementById("level-value")!,
    muteBtn: document.getElementById("mute-btn") as HTMLButtonElement,
    overlay: document.getElementById("overlay")!,
    overlayTitle: document.getElementById("overlay-title")!,
    overlaySubtitle: document.getElementById("overlay-subtitle")!,
    difficultySelect: document.getElementById("difficulty-select") as HTMLSelectElement,
    wallModeSelect: document.getElementById("wall-mode-select") as HTMLSelectElement,
    primaryActionBtn: document.getElementById("primary-action-btn") as HTMLButtonElement,
    dpadButtons: document.querySelectorAll<HTMLButtonElement>(".dpad-btn"),
  };
}

describe("GameController", () => {
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
  });

  it("handles keyboard arrows, Space pause/resume, and R restart", () => {
    const els = buildDom();
    const renderer = { render: vi.fn() } as unknown as CanvasRenderer;
    const audio = new AudioService(true);
    const controller = new GameController(els, renderer, audio);
    controller.attach();

    expect(controller.getState().status).toBe("idle");

    // Arrow key starts and queues UP turn
    const upEvent = new KeyboardEvent("keydown", { key: "ArrowUp", cancelable: true });
    controller.handleKeyDown(upEvent);
    expect(upEvent.defaultPrevented).toBe(true);
    expect(controller.getState().status).toBe("running");
    expect(controller.getState().inputQueue).toEqual(["UP"]);
    expect(els.overlay.classList.contains("hidden")).toBe(true);

    // Space pauses and reveals overlay
    controller.handleKeyDown(new KeyboardEvent("keydown", { key: " ", cancelable: true }));
    expect(controller.getState().status).toBe("paused");
    expect(els.overlay.classList.contains("hidden")).toBe(false);
    expect(els.overlayTitle.textContent).toBe("Paused");

    // R restarts running immediately
    controller.handleKeyDown(new KeyboardEvent("keydown", { key: "r", cancelable: true }));
    expect(controller.getState().status).toBe("running");
    expect(controller.getState().score).toBe(0);

    controller.detach();
  });

  it("advances simulation via fixed-timestep tick and syncs HUD", () => {
    const els = buildDom();
    const renderer = { render: vi.fn() } as unknown as CanvasRenderer;
    const audio = new AudioService(true);
    const controller = new GameController(els, renderer, audio);
    controller.startGame();

    const startHeadX = controller.getState().snake[0]!.x;
    controller.tick(controller.getState().tickIntervalMs);
    expect(controller.getState().snake[0]!.x).toBe(startHeadX + 1);
    expect(els.scoreValue.textContent).toBe("0");
    expect(els.levelValue.textContent).toBe("1");
  });
});
