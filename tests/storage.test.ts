import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  getHighScore,
  getSettings,
  saveHighScore,
  saveSettings,
} from "../src/services/storage";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe("high score storage", () => {
  it("stores scores per difficulty/wallMode and only overwrites when higher", () => {
    const storage = createMemoryStorage();
    expect(getHighScore("classic", "classic", storage)).toBe(0);

    expect(saveHighScore("classic", "classic", 12, storage)).toBe(12);
    expect(getHighScore("classic", "classic", storage)).toBe(12);

    // Lower score should not overwrite existing best
    expect(saveHighScore("classic", "classic", 7, storage)).toBe(12);
    expect(getHighScore("classic", "classic", storage)).toBe(12);

    // Different mode stays isolated
    expect(getHighScore("turbo", "wrap", storage)).toBe(0);
    expect(saveHighScore("turbo", "wrap", 25, storage)).toBe(25);
  });

  it("handles corrupted or throwing storage gracefully", () => {
    const storage = createMemoryStorage();
    storage.setItem("snake_pikachuuu_highscore_classic_classic", "not-a-number");
    expect(getHighScore("classic", "classic", storage)).toBe(0);

    const brokenStorage = {
      getItem() {
        throw new Error("denied");
      },
      setItem() {
        throw new Error("denied");
      },
    } as unknown as Storage;

    expect(getHighScore("classic", "classic", brokenStorage)).toBe(0);
    expect(saveHighScore("classic", "classic", 9, brokenStorage)).toBe(9);
  });
});

describe("settings storage", () => {
  it("persists and restores valid settings", () => {
    const storage = createMemoryStorage();
    expect(getSettings(storage)).toEqual(DEFAULT_SETTINGS);

    const custom = {
      difficulty: "turbo" as const,
      wallMode: "wrap" as const,
      muted: true,
    };
    saveSettings(custom, storage);
    expect(getSettings(storage)).toEqual(custom);
  });

  it("falls back to defaults on invalid JSON or invalid field values", () => {
    const storage = createMemoryStorage();
    storage.setItem("snake_pikachuuu_settings", "{invalid-json");
    expect(getSettings(storage)).toEqual(DEFAULT_SETTINGS);

    storage.setItem(
      "snake_pikachuuu_settings",
      JSON.stringify({ difficulty: "extreme", wallMode: "none", muted: "yes" }),
    );
    expect(getSettings(storage)).toEqual(DEFAULT_SETTINGS);
  });
});
