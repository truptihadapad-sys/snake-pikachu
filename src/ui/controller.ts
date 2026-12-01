import {
  createInitialState,
  queueDirection,
  stepGame,
} from "../engine/snakeEngine";
import type { CanvasRenderer } from "../renderer/canvasRenderer";
import type { AudioService } from "../services/audio";
import {
  getHighScore,
  getSettings,
  saveHighScore,
  saveSettings,
} from "../services/storage";
import type {
  Difficulty,
  Direction,
  GameState,
  WallMode,
} from "../types/game";

export interface ControllerElements {
  canvas: HTMLCanvasElement;
  scoreValue: HTMLElement;
  highScoreValue: HTMLElement;
  levelValue: HTMLElement;
  muteBtn: HTMLButtonElement;
  overlay: HTMLElement;
  overlayTitle: HTMLElement;
  overlaySubtitle: HTMLElement;
  difficultySelect: HTMLSelectElement;
  wallModeSelect: HTMLSelectElement;
  primaryActionBtn: HTMLButtonElement;
  dpadButtons: NodeListOf<HTMLButtonElement> | HTMLButtonElement[];
}

const KEY_TO_DIRECTION: Record<string, Direction> = {
  ArrowUp: "UP",
  w: "UP",
  W: "UP",
  ArrowDown: "DOWN",
  s: "DOWN",
  S: "DOWN",
  ArrowLeft: "LEFT",
  a: "LEFT",
  A: "LEFT",
  ArrowRight: "RIGHT",
  d: "RIGHT",
  D: "RIGHT",
};

/**
 * Coordinates the fixed-timestep game loop, DOM HUD, and keyboard/touch inputs.
 */
export class GameController {
  private readonly els: ControllerElements;
  private readonly renderer: CanvasRenderer;
  private readonly audio: AudioService;
  private readonly storage?: Storage;

  private state: GameState;
  private highScore: number;
  private accumulatorMs = 0;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private touchStart: { x: number; y: number } | null = null;

  private readonly onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private readonly onPrimaryClickBound = () => this.handlePrimaryAction();
  private readonly onMuteClickBound = () => this.toggleMute();
  private readonly onSettingsChangeBound = () => this.handleSettingsChange();

  constructor(
    els: ControllerElements,
    renderer: CanvasRenderer,
    audio: AudioService,
    storage?: Storage,
  ) {
    this.els = els;
    this.renderer = renderer;
    this.audio = audio;
    this.storage = storage;

    const settings = getSettings(this.storage);
    this.audio.setMuted(settings.muted);
    this.els.difficultySelect.value = settings.difficulty;
    this.els.wallModeSelect.value = settings.wallMode;

    this.state = createInitialState({
      difficulty: settings.difficulty,
      wallMode: settings.wallMode,
    });
    this.highScore = getHighScore(
      settings.difficulty,
      settings.wallMode,
      this.storage,
    );
  }

  public getState(): GameState {
    return this.state;
  }

  public attach(): void {
    window.addEventListener("keydown", this.onKeyDownBound);
    this.els.primaryActionBtn.addEventListener("click", this.onPrimaryClickBound);
    this.els.muteBtn.addEventListener("click", this.onMuteClickBound);
    this.els.difficultySelect.addEventListener("change", this.onSettingsChangeBound);
    this.els.wallModeSelect.addEventListener("change", this.onSettingsChangeBound);

    for (const btn of this.els.dpadButtons) {
      btn.addEventListener("click", () => {
        const dir = btn.dataset.dir as Direction | undefined;
        if (dir) {
          this.handleDirectionInput(dir);
        }
      });
    }

    this.els.canvas.addEventListener(
      "touchstart",
      (e) => {
        const touch = e.touches[0];
        if (touch) {
          this.touchStart = { x: touch.clientX, y: touch.clientY };
        }
      },
      { passive: true },
    );

    this.els.canvas.addEventListener(
      "touchend",
      (e) => {
        if (!this.touchStart) {
          return;
        }
        const touch = e.changedTouches[0];
        if (!touch) {
          return;
        }
        const dx = touch.clientX - this.touchStart.x;
        const dy = touch.clientY - this.touchStart.y;
        this.touchStart = null;

        if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) {
          return;
        }
        if (Math.abs(dx) > Math.abs(dy)) {
          this.handleDirectionInput(dx > 0 ? "RIGHT" : "LEFT");
        } else {
          this.handleDirectionInput(dy > 0 ? "DOWN" : "UP");
        }
      },
      { passive: true },
    );

    this.syncHud();
    this.renderer.render(this.state, 0);
    this.startLoop();
  }

  public detach(): void {
    window.removeEventListener("keydown", this.onKeyDownBound);
    this.els.primaryActionBtn.removeEventListener("click", this.onPrimaryClickBound);
    this.els.muteBtn.removeEventListener("click", this.onMuteClickBound);
    this.els.difficultySelect.removeEventListener("change", this.onSettingsChangeBound);
    this.els.wallModeSelect.removeEventListener("change", this.onSettingsChangeBound);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public startGame(): void {
    this.accumulatorMs = 0;
    this.state = {
      ...createInitialState({
        difficulty: this.els.difficultySelect.value as Difficulty,
        wallMode: this.els.wallModeSelect.value as WallMode,
      }),
      status: "running",
    };
    this.syncHud();
    this.renderer.render(this.state, performance.now());
  }

  public togglePause(): void {
    if (this.state.status === "running") {
      this.state = { ...this.state, status: "paused" };
    } else if (this.state.status === "paused") {
      this.state = { ...this.state, status: "running" };
    }
    this.syncHud();
  }

  public handleKeyDown(event: KeyboardEvent): void {
    const dir = KEY_TO_DIRECTION[event.key];
    if (dir) {
      event.preventDefault();
      this.handleDirectionInput(dir);
      return;
    }

    if (event.key === " ") {
      event.preventDefault();
      if (this.state.status === "running" || this.state.status === "paused") {
        this.togglePause();
      } else {
        this.startGame();
      }
      return;
    }

    if (event.key === "r" || event.key === "R") {
      event.preventDefault();
      this.startGame();
      return;
    }

    if (event.key === "Enter" && this.state.status !== "running") {
      event.preventDefault();
      this.handlePrimaryAction();
    }
  }

  public tick(deltaMs: number): void {
    if (this.state.status !== "running") {
      return;
    }

    this.accumulatorMs += Math.min(deltaMs, 250);
    while (
      this.state.status === "running" &&
      this.accumulatorMs >= this.state.tickIntervalMs
    ) {
      this.accumulatorMs -= this.state.tickIntervalMs;
      const prev = this.state;
      const next = stepGame(prev);
      this.state = next;

      if (next.score > prev.score) {
        if (next.level > prev.level) {
          this.audio.playMilestone();
        } else {
          this.audio.playEat();
        }
        this.highScore = saveHighScore(
          next.config.difficulty,
          next.config.wallMode,
          next.score,
          this.storage,
        );
      }

      if (next.status === "gameover") {
        this.audio.playGameOver();
      }
    }

    this.syncHud();
  }

  public syncHud(): void {
    this.els.scoreValue.textContent = String(this.state.score);
    this.els.highScoreValue.textContent = String(this.highScore);
    this.els.levelValue.textContent = String(this.state.level);

    const muted = this.audio.isMuted();
    this.els.muteBtn.textContent = muted ? "Sound: Off" : "Sound: On";
    this.els.muteBtn.setAttribute("aria-pressed", String(muted));

    const { status, score } = this.state;
    if (status === "running") {
      this.els.overlay.classList.add("hidden");
      return;
    }

    this.els.overlay.classList.remove("hidden");
    if (status === "idle") {
      this.els.overlayTitle.textContent = "Ready to Spark?";
      this.els.overlaySubtitle.textContent =
        "Collect Poké-berries and grow without hitting walls or yourself.";
      this.els.primaryActionBtn.textContent = "Start Game";
    } else if (status === "paused") {
      this.els.overlayTitle.textContent = "Paused";
      this.els.overlaySubtitle.textContent = "Press Space or Resume to continue.";
      this.els.primaryActionBtn.textContent = "Resume";
    } else if (status === "won") {
      this.els.overlayTitle.textContent = "Arena Cleared!";
      this.els.overlaySubtitle.textContent = `Perfect score: ${score}!`;
      this.els.primaryActionBtn.textContent = "Play Again";
    } else {
      this.els.overlayTitle.textContent = "Game Over";
      this.els.overlaySubtitle.textContent = `Final Score: ${score} · Best: ${this.highScore}`;
      this.els.primaryActionBtn.textContent = "Play Again";
    }
  }

  private handleDirectionInput(dir: Direction): void {
    if (this.state.status === "idle") {
      this.startGame();
    }
    if (this.state.status === "running") {
      this.state = queueDirection(this.state, dir);
    }
  }

  private handlePrimaryAction(): void {
    if (this.state.status === "paused") {
      this.togglePause();
    } else {
      this.startGame();
    }
  }

  private toggleMute(): void {
    const nextMuted = !this.audio.isMuted();
    this.audio.setMuted(nextMuted);
    saveSettings(
      {
        difficulty: this.els.difficultySelect.value as Difficulty,
        wallMode: this.els.wallModeSelect.value as WallMode,
        muted: nextMuted,
      },
      this.storage,
    );
    this.syncHud();
  }

  private handleSettingsChange(): void {
    const difficulty = this.els.difficultySelect.value as Difficulty;
    const wallMode = this.els.wallModeSelect.value as WallMode;
    saveSettings(
      {
        difficulty,
        wallMode,
        muted: this.audio.isMuted(),
      },
      this.storage,
    );
    this.highScore = getHighScore(difficulty, wallMode, this.storage);
    if (this.state.status === "idle" || this.state.status === "gameover" || this.state.status === "won") {
      this.state = createInitialState({ difficulty, wallMode });
    }
    this.syncHud();
    this.renderer.render(this.state, performance.now());
  }

  private startLoop(): void {
    const frame = (timestamp: number) => {
      if (this.lastTimestamp === 0) {
        this.lastTimestamp = timestamp;
      }
      const deltaMs = timestamp - this.lastTimestamp;
      this.lastTimestamp = timestamp;

      this.tick(deltaMs);
      this.renderer.render(this.state, timestamp);
      this.rafId = requestAnimationFrame(frame);
    };
    this.rafId = requestAnimationFrame(frame);
  }
}
