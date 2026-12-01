import { describe, expect, it, vi } from "vitest";
import { AudioService, type AudioContextLike } from "../src/services/audio";

function createMockAudioContext() {
  const oscillators: { type: string; freq: number[]; started: number[]; stopped: number[] }[] = [];
  const resume = vi.fn();

  const context: AudioContextLike = {
    currentTime: 10,
    state: "suspended",
    destination: {},
    resume,
    createOscillator() {
      const record = { type: "", freq: [] as number[], started: [] as number[], stopped: [] as number[] };
      oscillators.push(record);
      return {
        set type(value: OscillatorType) {
          record.type = value;
        },
        get type() {
          return record.type as OscillatorType;
        },
        frequency: {
          setValueAtTime(value: number) {
            record.freq.push(value);
          },
        },
        connect: vi.fn(),
        start(when = 0) {
          record.started.push(when);
        },
        stop(when = 0) {
          record.stopped.push(when);
        },
      };
    },
    createGain() {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
    },
  };

  return { context, oscillators, resume };
}

describe("AudioService", () => {
  it("tracks mute state and suppresses audio context creation when muted", () => {
    const factory = vi.fn(() => createMockAudioContext().context);
    const service = new AudioService(true, factory);

    expect(service.isMuted()).toBe(true);
    service.playEat();
    service.playMilestone();
    service.playGameOver();
    service.playElimination();
    service.playVictory();
    expect(factory).not.toHaveBeenCalled();

    service.setMuted(false);
    expect(service.isMuted()).toBe(false);
  });

  it("lazily initializes AudioContext and schedules tones for eat, milestone, game over, elimination, and victory", () => {
    const mock = createMockAudioContext();
    const factory = vi.fn(() => mock.context);
    const service = new AudioService(false, factory);

    service.playEat();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(mock.resume).toHaveBeenCalledTimes(1);
    expect(mock.oscillators).toHaveLength(2);

    service.playMilestone();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(mock.oscillators).toHaveLength(5);

    service.playGameOver();
    expect(mock.oscillators).toHaveLength(7);

    service.playElimination();
    expect(mock.oscillators).toHaveLength(9);

    service.playVictory();
    expect(mock.oscillators).toHaveLength(13);
  });
});
