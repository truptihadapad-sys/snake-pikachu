import {
  computeBotDirection,
  createMultiGameState,
  queuePlayerDirection,
  stepMultiGame,
} from "../engine/snakeEngine";
import type { CanvasRenderer } from "../renderer/canvasRenderer";
import type { AudioService } from "../services/audio";
import type { MultiplayerService } from "../services/multiplayer";
import {
  getHighScore,
  getSettings,
  saveHighScore,
  saveSettings,
} from "../services/storage";
import type {
  Difficulty,
  Direction,
  GameMode,
  MultiGameState,
  PlayerSpec,
  WallMode,
} from "../types/game";

export interface ControllerElements {
  canvas: HTMLCanvasElement;
  scoreValue: HTMLElement;
  highScoreValue: HTMLElement;
  levelValue: HTMLElement;
  scoreboard: HTMLElement;
  muteBtn: HTMLButtonElement;
  overlay: HTMLElement;
  overlayTitle: HTMLElement;
  overlaySubtitle: HTMLElement;
  modeSelect: HTMLSelectElement;
  difficultySelect: HTMLSelectElement;
  wallModeSelect: HTMLSelectElement;
  onlineControls: HTMLElement;
  roomCodeInput: HTMLInputElement;
  roomActionBtn: HTMLButtonElement;
  copyLinkBtn: HTMLButtonElement;
  roomStatus: HTMLElement;
  primaryActionBtn: HTMLButtonElement;
  dpadButtons: NodeListOf<HTMLButtonElement> | HTMLButtonElement[];
}

const WASD_KEYS: Record<string, Direction> = {
  w: "UP",
  W: "UP",
  s: "DOWN",
  S: "DOWN",
  a: "LEFT",
  A: "LEFT",
  d: "RIGHT",
  D: "RIGHT",
};

const ARROW_KEYS: Record<string, Direction> = {
  ArrowUp: "UP",
  ArrowDown: "DOWN",
  ArrowLeft: "LEFT",
  ArrowRight: "RIGHT",
};

/**
 * Orchestrates Local 2P, AI Bot arena, and WebRTC Online multiplayer gameplay.
 */
export class GameController {
  private readonly els: ControllerElements;
  private readonly renderer: CanvasRenderer;
  private readonly audio: AudioService;
  private readonly multiplayer: MultiplayerService;
  private readonly storage?: Storage;

  private state: MultiGameState;
  private localPlayerId = "p1";
  private highScore: number;
  private accumulatorMs = 0;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private touchStart: { x: number; y: number } | null = null;
  private activeRoomCode: string | null = null;
  private onlineGuests: string[] = [];

  private readonly onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private readonly onPrimaryClickBound = () => this.handlePrimaryAction();
  private readonly onMuteClickBound = () => this.toggleMute();
  private readonly onSettingsChangeBound = () => this.handleSettingsChange();
  private readonly onRoomActionBound = () => this.handleRoomAction();
  private readonly onCopyLinkBound = () => this.copyInviteLink();

  constructor(
    els: ControllerElements,
    renderer: CanvasRenderer,
    audio: AudioService,
    multiplayer: MultiplayerService,
    storage?: Storage,
  ) {
    this.els = els;
    this.renderer = renderer;
    this.audio = audio;
    this.multiplayer = multiplayer;
    this.storage = storage;

    const settings = getSettings(this.storage);
    this.audio.setMuted(settings.muted);
    this.els.difficultySelect.value = settings.difficulty;
    this.els.wallModeSelect.value = settings.wallMode;

    const roomParam = this.readRoomQueryParam();
    if (roomParam) {
      this.els.modeSelect.value = "online-guest";
      this.els.roomCodeInput.value = roomParam;
    }

    const mode = (this.els.modeSelect.value as GameMode) || "bots";
    this.state = this.buildMatchState(mode, settings.difficulty, settings.wallMode);
    this.highScore = getHighScore(
      settings.difficulty,
      settings.wallMode,
      this.storage,
    );
  }

  public getState(): MultiGameState {
    return this.state;
  }

  public attach(): void {
    window.addEventListener("keydown", this.onKeyDownBound);
    this.els.primaryActionBtn.addEventListener("click", this.onPrimaryClickBound);
    this.els.muteBtn.addEventListener("click", this.onMuteClickBound);
    this.els.modeSelect.addEventListener("change", this.onSettingsChangeBound);
    this.els.difficultySelect.addEventListener("change", this.onSettingsChangeBound);
    this.els.wallModeSelect.addEventListener("change", this.onSettingsChangeBound);
    this.els.roomActionBtn.addEventListener("click", this.onRoomActionBound);
    this.els.copyLinkBtn.addEventListener("click", this.onCopyLinkBound);

    for (const btn of this.els.dpadButtons) {
      btn.addEventListener("click", () => {
        const dir = btn.dataset.dir as Direction | undefined;
        if (dir) {
          this.dispatchDirection(this.localPlayerId, dir);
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
        const dir: Direction =
          Math.abs(dx) > Math.abs(dy)
            ? dx > 0
              ? "RIGHT"
              : "LEFT"
            : dy > 0
              ? "DOWN"
              : "UP";
        this.dispatchDirection(this.localPlayerId, dir);
      },
      { passive: true },
    );

    this.syncOnlineControlsVisibility();
    this.syncHud();
    this.renderer.render(this.state, 0);
    this.startLoop();
  }

  public detach(): void {
    window.removeEventListener("keydown", this.onKeyDownBound);
    this.els.primaryActionBtn.removeEventListener("click", this.onPrimaryClickBound);
    this.els.muteBtn.removeEventListener("click", this.onMuteClickBound);
    this.els.modeSelect.removeEventListener("change", this.onSettingsChangeBound);
    this.els.difficultySelect.removeEventListener("change", this.onSettingsChangeBound);
    this.els.wallModeSelect.removeEventListener("change", this.onSettingsChangeBound);
    this.els.roomActionBtn.removeEventListener("click", this.onRoomActionBound);
    this.els.copyLinkBtn.removeEventListener("click", this.onCopyLinkBound);
    this.multiplayer.destroy();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public startGame(): void {
    const mode = this.els.modeSelect.value as GameMode;
    if (mode === "online-guest") {
      return;
    }

    this.accumulatorMs = 0;
    const difficulty = this.els.difficultySelect.value as Difficulty;
    const wallMode = this.els.wallModeSelect.value as WallMode;
    this.state = {
      ...this.buildMatchState(mode, difficulty, wallMode),
      status: "running",
    };

    if (mode === "online-host") {
      this.multiplayer.broadcastState(this.state);
    }

    this.syncHud();
    this.renderer.render(this.state, performance.now());
  }

  public togglePause(): void {
    if (this.state.mode === "online-guest") {
      return;
    }
    if (this.state.status === "running") {
      this.state = { ...this.state, status: "paused" };
    } else if (this.state.status === "paused") {
      this.state = { ...this.state, status: "running" };
    }
    if (this.state.mode === "online-host") {
      this.multiplayer.broadcastState(this.state);
    }
    this.syncHud();
  }

  public handleKeyDown(event: KeyboardEvent): void {
    const targetTag = (event.target as HTMLElement | null)?.tagName;
    if (targetTag === "INPUT" || targetTag === "SELECT") {
      return;
    }

    const wasdDir = WASD_KEYS[event.key];
    const arrowDir = ARROW_KEYS[event.key];

    if (this.state.mode === "local2p") {
      if (wasdDir) {
        event.preventDefault();
        this.dispatchDirection("p1", wasdDir);
        return;
      }
      if (arrowDir) {
        event.preventDefault();
        this.dispatchDirection("p2", arrowDir);
        return;
      }
    } else if (wasdDir || arrowDir) {
      event.preventDefault();
      this.dispatchDirection(this.localPlayerId, (wasdDir ?? arrowDir)!);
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
    if (this.state.mode === "online-guest" || this.state.status !== "running") {
      return;
    }

    this.accumulatorMs += Math.min(deltaMs, 250);
    while (
      this.state.status === "running" &&
      this.accumulatorMs >= this.state.tickIntervalMs
    ) {
      this.accumulatorMs -= this.state.tickIntervalMs;
      const prev = this.state;

      // Drive AI bots before stepping
      let withBotMoves = prev;
      for (const snake of prev.snakes) {
        if (snake.isBot && snake.alive) {
          const dir = computeBotDirection(withBotMoves, snake.id);
          withBotMoves = queuePlayerDirection(withBotMoves, snake.id, dir);
        }
      }

      const next = stepMultiGame(withBotMoves);
      this.state = next;

      this.handleTickFeedback(prev, next);
      if (next.mode === "online-host") {
        this.multiplayer.broadcastState(next);
      }
    }

    this.syncHud();
  }

  public syncHud(): void {
    const localSnake =
      this.state.snakes.find((s) => s.id === this.localPlayerId) ??
      this.state.snakes[0];
    const score = localSnake?.score ?? 0;
    const level = Math.floor(score / 5) + 1;

    this.els.scoreValue.textContent = String(score);
    this.els.highScoreValue.textContent = String(this.highScore);
    this.els.levelValue.textContent = String(level);

    const muted = this.audio.isMuted();
    this.els.muteBtn.textContent = muted ? "Sound: Off" : "Sound: On";
    this.els.muteBtn.setAttribute("aria-pressed", String(muted));

    this.renderScoreboard();

    if (this.state.status === "running") {
      this.els.overlay.classList.add("hidden");
      return;
    }

    this.els.overlay.classList.remove("hidden");
    const winner = this.state.winnerId
      ? this.state.snakes.find((s) => s.id === this.state.winnerId)
      : null;

    if (this.state.status === "idle") {
      this.els.overlayTitle.textContent = "Multiplayer Arena";
      this.els.overlaySubtitle.textContent =
        "Hit another snake's body to eliminate them and eat their dropped loot!";
      this.els.primaryActionBtn.textContent =
        this.els.modeSelect.value === "online-guest"
          ? "Waiting for Host..."
          : "Start Match";
    } else if (this.state.status === "paused") {
      this.els.overlayTitle.textContent = "Paused";
      this.els.overlaySubtitle.textContent = "Press Space or Resume to continue.";
      this.els.primaryActionBtn.textContent = "Resume";
    } else if (this.state.status === "won" && winner) {
      this.els.overlayTitle.textContent = `${winner.name} Wins!`;
      this.els.overlaySubtitle.textContent = `Winning score: ${winner.score} · Best: ${this.highScore}`;
      this.els.primaryActionBtn.textContent = "Play Again";
    } else {
      this.els.overlayTitle.textContent = "Match Over";
      this.els.overlaySubtitle.textContent = `Your Score: ${score} · Best: ${this.highScore}`;
      this.els.primaryActionBtn.textContent = "Play Again";
    }
  }

  private renderScoreboard(): void {
    this.els.scoreboard.innerHTML = "";
    for (const snake of this.state.snakes) {
      const pill = document.createElement("span");
      pill.className = snake.alive ? "player-pill" : "player-pill eliminated";

      const dot = document.createElement("span");
      dot.className = "player-dot";
      dot.style.backgroundColor = snake.color.primary;

      const label = document.createElement("span");
      label.textContent = `${snake.name}: ${snake.score}`;

      pill.append(dot, label);
      this.els.scoreboard.appendChild(pill);
    }
  }

  private buildMatchState(
    mode: GameMode,
    difficulty: Difficulty,
    wallMode: WallMode,
  ): MultiGameState {
    const players: PlayerSpec[] =
      mode === "local2p"
        ? [
            { id: "p1", name: "P1 (WASD)", isBot: false },
            { id: "p2", name: "P2 (Arrows)", isBot: false },
          ]
        : mode === "online-host" || mode === "online-guest"
          ? [
              { id: "p1", name: "Host", isBot: false },
              ...this.onlineGuests.map((id, idx) => ({
                id,
                name: `Player ${idx + 2}`,
                isBot: false,
              })),
            ]
          : [
              { id: "p1", name: "You", isBot: false },
              { id: "bot1", name: "Crimson Bot", isBot: true },
              { id: "bot2", name: "Cyan Bot", isBot: true },
              { id: "bot3", name: "Emerald Bot", isBot: true },
            ];

    return createMultiGameState({ difficulty, wallMode }, players, mode);
  }

  private dispatchDirection(playerId: string, dir: Direction): void {
    if (this.state.mode === "online-guest") {
      this.multiplayer.sendInput(dir);
      return;
    }
    if (this.state.status === "idle") {
      this.startGame();
    }
    if (this.state.status === "running") {
      this.state = queuePlayerDirection(this.state, playerId, dir);
    }
  }

  private handleTickFeedback(prev: MultiGameState, next: MultiGameState): void {
    const prevLocal = prev.snakes.find((s) => s.id === this.localPlayerId);
    const nextLocal = next.snakes.find((s) => s.id === this.localPlayerId);

    if (nextLocal && prevLocal && nextLocal.score > prevLocal.score) {
      this.audio.playEat();
      this.highScore = saveHighScore(
        next.config.difficulty,
        next.config.wallMode,
        nextLocal.score,
        this.storage,
      );
    }

    const someoneDied = prev.snakes.some((oldS) => {
      const curS = next.snakes.find((n) => n.id === oldS.id);
      return oldS.alive && curS && !curS.alive;
    });
    if (someoneDied && next.status === "running") {
      this.audio.playElimination();
    }

    if (next.status === "won") {
      this.audio.playVictory();
    } else if (next.status === "gameover") {
      this.audio.playGameOver();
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
    const mode = this.els.modeSelect.value as GameMode;
    const difficulty = this.els.difficultySelect.value as Difficulty;
    const wallMode = this.els.wallModeSelect.value as WallMode;

    if (mode !== "online-host" && mode !== "online-guest") {
      this.multiplayer.destroy();
      this.activeRoomCode = null;
      this.onlineGuests = [];
      this.localPlayerId = "p1";
    }

    saveSettings(
      { difficulty, wallMode, muted: this.audio.isMuted() },
      this.storage,
    );
    this.highScore = getHighScore(difficulty, wallMode, this.storage);
    this.syncOnlineControlsVisibility();

    if (this.state.status !== "running") {
      this.state = this.buildMatchState(mode, difficulty, wallMode);
    }
    this.syncHud();
    this.renderer.render(this.state, performance.now());
  }

  private syncOnlineControlsVisibility(): void {
    const mode = this.els.modeSelect.value as GameMode;
    const isOnline = mode === "online-host" || mode === "online-guest";
    this.els.onlineControls.classList.toggle("hidden", !isOnline);
    this.els.roomActionBtn.textContent =
      mode === "online-host" ? "Create Room" : "Join Room";
    this.els.roomCodeInput.readOnly = mode === "online-host";
    this.els.copyLinkBtn.classList.toggle(
      "hidden",
      !(mode === "online-host" && this.activeRoomCode),
    );
  }

  private handleRoomAction(): void {
    const mode = this.els.modeSelect.value as GameMode;
    if (mode === "online-host") {
      this.localPlayerId = "p1";
      this.onlineGuests = [];
      const code = this.multiplayer.hostRoom({
        onRoomReady: (roomId) => {
          this.activeRoomCode = roomId;
          this.els.roomCodeInput.value = roomId;
          this.els.roomStatus.textContent = `Room ${roomId} ready — share invite link!`;
          this.syncOnlineControlsVisibility();
        },
        onGuestJoin: (guestId) => {
          this.onlineGuests = [...this.onlineGuests, guestId];
          this.els.roomStatus.textContent = `${this.onlineGuests.length} guest(s) connected.`;
          this.state = this.buildMatchState(
            "online-host",
            this.els.difficultySelect.value as Difficulty,
            this.els.wallModeSelect.value as WallMode,
          );
          this.multiplayer.broadcastState(this.state);
          this.syncHud();
        },
        onGuestLeave: (guestId) => {
          this.onlineGuests = this.onlineGuests.filter((id) => id !== guestId);
          this.els.roomStatus.textContent = `${guestId} disconnected.`;
        },
        onGuestInput: (guestId, dir) => {
          if (this.state.status === "running") {
            this.state = queuePlayerDirection(this.state, guestId, dir);
          }
        },
        onError: (err) => {
          this.els.roomStatus.textContent = `Connection error: ${err.message}`;
        },
      });
      this.activeRoomCode = code;
      this.els.roomCodeInput.value = code;
      this.els.roomStatus.textContent = `Opening room ${code}...`;
      this.syncOnlineControlsVisibility();
      return;
    }

    if (mode === "online-guest") {
      const code = this.els.roomCodeInput.value.trim().toUpperCase();
      if (!code) {
        this.els.roomStatus.textContent = "Enter a room code to join.";
        return;
      }
      this.els.roomStatus.textContent = `Connecting to ${code}...`;
      this.multiplayer.joinRoom(code, {
        onConnected: (assignedId, roomId) => {
          this.localPlayerId = assignedId;
          this.els.roomStatus.textContent = `Joined room ${roomId} as ${assignedId}`;
        },
        onState: (remoteState) => {
          this.state = remoteState;
          this.syncHud();
          this.renderer.render(this.state, performance.now());
        },
        onDisconnected: () => {
          this.els.roomStatus.textContent = "Disconnected from host.";
        },
        onError: (err) => {
          this.els.roomStatus.textContent = `Connection error: ${err.message}`;
        },
      });
    }
  }

  private copyInviteLink(): void {
    if (!this.activeRoomCode || typeof window === "undefined") {
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set("room", this.activeRoomCode);
    void navigator.clipboard?.writeText(url.toString());
    this.els.roomStatus.textContent = "Invite link copied!";
  }

  private readRoomQueryParam(): string | null {
    if (typeof window === "undefined") {
      return null;
    }
    return new URLSearchParams(window.location.search).get("room");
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
