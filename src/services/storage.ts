import type { Difficulty, GameSettings, WallMode } from "../types/game";

const HIGH_SCORE_PREFIX = "snake_pikachuuu_highscore";
const SETTINGS_KEY = "snake_pikachuuu_settings";

const VALID_DIFFICULTIES: readonly Difficulty[] = ["chill", "classic", "turbo"];
const VALID_WALL_MODES: readonly WallMode[] = ["classic", "wrap"];

export const DEFAULT_SETTINGS: GameSettings = {
  difficulty: "classic",
  wallMode: "classic",
  muted: false,
};

function resolveStorage(customStorage?: Storage): Storage | null {
  if (customStorage) {
    return customStorage;
  }
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function getHighScoreKey(difficulty: Difficulty, wallMode: WallMode): string {
  return `${HIGH_SCORE_PREFIX}_${difficulty}_${wallMode}`;
}

/**
 * Reads the persisted high score for a given difficulty and wall mode.
 */
export function getHighScore(
  difficulty: Difficulty,
  wallMode: WallMode,
  customStorage?: Storage,
): number {
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return 0;
  }

  try {
    const raw = storage.getItem(getHighScoreKey(difficulty, wallMode));
    if (raw === null) {
      return 0;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

/**
 * Persists the score if it exceeds the current stored high score, returning the resulting best score.
 */
export function saveHighScore(
  difficulty: Difficulty,
  wallMode: WallMode,
  score: number,
  customStorage?: Storage,
): number {
  const normalizedScore = Number.isFinite(score) && score > 0 ? Math.floor(score) : 0;
  const currentBest = getHighScore(difficulty, wallMode, customStorage);
  if (normalizedScore <= currentBest) {
    return currentBest;
  }

  const storage = resolveStorage(customStorage);
  if (storage) {
    try {
      storage.setItem(
        getHighScoreKey(difficulty, wallMode),
        String(normalizedScore),
      );
    } catch {
      // Ignore storage quota or security errors; still return the session best.
    }
  }

  return normalizedScore;
}

/**
 * Reads and validates persisted user settings, falling back to defaults when missing or corrupt.
 */
export function getSettings(customStorage?: Storage): GameSettings {
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return { ...DEFAULT_SETTINGS };
  }

  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) {
      return { ...DEFAULT_SETTINGS };
    }
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const difficulty = VALID_DIFFICULTIES.includes(parsed.difficulty as Difficulty)
      ? (parsed.difficulty as Difficulty)
      : DEFAULT_SETTINGS.difficulty;
    const wallMode = VALID_WALL_MODES.includes(parsed.wallMode as WallMode)
      ? (parsed.wallMode as WallMode)
      : DEFAULT_SETTINGS.wallMode;
    const muted =
      typeof parsed.muted === "boolean" ? parsed.muted : DEFAULT_SETTINGS.muted;

    return { difficulty, wallMode, muted };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Saves user game settings to localStorage safely.
 */
export function saveSettings(
  settings: GameSettings,
  customStorage?: Storage,
): void {
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return;
  }

  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage write errors (e.g. private mode quota restrictions).
  }
}
