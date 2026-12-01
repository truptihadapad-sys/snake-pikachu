import "./styles/main.css";
import { CanvasRenderer } from "./renderer/canvasRenderer";
import { AudioService } from "./services/audio";
import { MultiplayerService } from "./services/multiplayer";
import { GameController, type ControllerElements } from "./ui/controller";

function queryElements(): ControllerElements {
  const getById = <T extends HTMLElement>(id: string): T => {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required DOM element #${id}`);
    }
    return el as T;
  };

  return {
    canvas: getById<HTMLCanvasElement>("game-canvas"),
    scoreValue: getById("score-value"),
    highScoreValue: getById("highscore-value"),
    levelValue: getById("level-value"),
    scoreboard: getById("scoreboard"),
    muteBtn: getById<HTMLButtonElement>("mute-btn"),
    overlay: getById("overlay"),
    overlayTitle: getById("overlay-title"),
    overlaySubtitle: getById("overlay-subtitle"),
    modeSelect: getById<HTMLSelectElement>("mode-select"),
    difficultySelect: getById<HTMLSelectElement>("difficulty-select"),
    wallModeSelect: getById<HTMLSelectElement>("wall-mode-select"),
    onlineControls: getById("online-controls"),
    roomCodeInput: getById<HTMLInputElement>("room-code-input"),
    roomActionBtn: getById<HTMLButtonElement>("room-action-btn"),
    copyLinkBtn: getById<HTMLButtonElement>("copy-link-btn"),
    roomStatus: getById("room-status"),
    primaryActionBtn: getById<HTMLButtonElement>("primary-action-btn"),
    dpadButtons: document.querySelectorAll<HTMLButtonElement>(".dpad-btn"),
  };
}

function bootstrap(): void {
  const els = queryElements();
  const renderer = new CanvasRenderer(els.canvas, 520);

  const syncCanvasSize = () => {
    const rect = els.canvas.getBoundingClientRect();
    const logicalSize = rect.width > 0 ? rect.width : 520;
    renderer.resize(logicalSize, window.devicePixelRatio || 1);
  };

  syncCanvasSize();
  window.addEventListener("resize", syncCanvasSize);

  const audio = new AudioService();
  const multiplayer = new MultiplayerService();
  const controller = new GameController(els, renderer, audio, multiplayer);
  controller.attach();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap);
} else {
  bootstrap();
}
