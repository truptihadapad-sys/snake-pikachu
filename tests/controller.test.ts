// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CanvasRenderer } from "../src/renderer/canvasRenderer";
import { AudioService } from "../src/services/audio";
import { MultiplayerService } from "../src/services/multiplayer";
import { GameController, type ControllerElements } from "../src/ui/controller";

function buildDom(): ControllerElements {
  document.body.innerHTML = `
    <span id="score-value">0</span>
    <span id="highscore-value">0</span>
    <span id="level-value">1</span>
    <div id="scoreboard"></div>
    <button id="mute-btn" type="button">Sound: On</button>
    <canvas id="game-canvas" width="520" height="520"></canvas>
    <div id="overlay" class="overlay">
      <h2 id="overlay-title"></h2>
      <p id="overlay-subtitle"></p>
      <select id="mode-select">
        <option value="bots" selected>Bots</option>
        <option value="local2p">Local 2P</option>
        <option value="online-host">Online Host</option>
        <option value="online-guest">Online Guest</option>
      </select>
      <select id="difficulty-select">
        <option value="chill">Chill</option>
        <option value="classic" selected>Classic</option>
        <option value="turbo">Turbo</option>
      </select>
      <select id="wall-mode-select">
        <option value="classic" selected>Classic</option>
        <option value="wrap">Wrap</option>
      </select>
      <div id="online-controls" class="hidden">
        <input id="room-code-input" type="text" />
        <button id="room-action-btn" type="button">Create Room</button>
        <button id="copy-link-btn" type="button" class="hidden">Copy Invite Link</button>
        <p id="room-status"></p>
      </div>
      <button id="primary-action-btn" type="button">Start Match</button>
    </div>
    <button class="dpad-btn" data-dir="UP">▲</button>
  `;

  return {
    canvas: document.getElementById("game-canvas") as HTMLCanvasElement,
    scoreValue: document.getElementById("score-value")!,
    highScoreValue: document.getElementById("highscore-value")!,
    levelValue: document.getElementById("level-value")!,
    scoreboard: document.getElementById("scoreboard")!,
    muteBtn: document.getElementById("mute-btn") as HTMLButtonElement,
    overlay: document.getElementById("overlay")!,
    overlayTitle: document.getElementById("overlay-title")!,
    overlaySubtitle: document.getElementById("overlay-subtitle")!,
    modeSelect: document.getElementById("mode-select") as HTMLSelectElement,
    difficultySelect: document.getElementById("difficulty-select") as HTMLSelectElement,
    wallModeSelect: document.getElementById("wall-mode-select") as HTMLSelectElement,
    onlineControls: document.getElementById("online-controls")!,
    roomCodeInput: document.getElementById("room-code-input") as HTMLInputElement,
    roomActionBtn: document.getElementById("room-action-btn") as HTMLButtonElement,
    copyLinkBtn: document.getElementById("copy-link-btn") as HTMLButtonElement,
    roomStatus: document.getElementById("room-status")!,
    primaryActionBtn: document.getElementById("primary-action-btn") as HTMLButtonElement,
    dpadButtons: document.querySelectorAll<HTMLButtonElement>(".dpad-btn"),
  };
}

describe("GameController (Multiplayer)", () => {
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
  });

  it("renders multi-snake scoreboard and handles Local 2P WASD vs Arrow inputs", () => {
    const els = buildDom();
    els.modeSelect.value = "local2p";
    const renderer = { render: vi.fn() } as unknown as CanvasRenderer;
    const audio = new AudioService(true);
    const mp = new MultiplayerService(() => ({
      on: vi.fn(),
      connect: vi.fn(),
      destroy: vi.fn(),
    }));
    const controller = new GameController(els, renderer, audio, mp);
    controller.attach();

    expect(els.scoreboard.querySelectorAll(".player-pill")).toHaveLength(2);

    controller.handleKeyDown(new KeyboardEvent("keydown", { key: "s", cancelable: true }));
    controller.handleKeyDown(new KeyboardEvent("keydown", { key: "ArrowUp", cancelable: true }));

    const snakes = controller.getState().snakes;
    expect(controller.getState().status).toBe("running");
    expect(snakes[0]!.inputQueue).toEqual(["DOWN"]);
    expect(snakes[1]!.inputQueue).toEqual(["UP"]);

    controller.detach();
  });

  it("toggles online controls visibility when switching to online-host", () => {
    const els = buildDom();
    const renderer = { render: vi.fn() } as unknown as CanvasRenderer;
    const audio = new AudioService(true);
    const mp = new MultiplayerService(() => ({
      on: vi.fn(),
      connect: vi.fn(),
      destroy: vi.fn(),
    }));
    const controller = new GameController(els, renderer, audio, mp);
    controller.attach();

    expect(els.onlineControls.classList.contains("hidden")).toBe(true);
    els.modeSelect.value = "online-host";
    els.modeSelect.dispatchEvent(new Event("change"));
    expect(els.onlineControls.classList.contains("hidden")).toBe(false);

    controller.detach();
  });
});
