export interface AudioNodeLike {
  connect(destination: unknown): void;
}

export interface OscillatorLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: { setValueAtTime(value: number, startTime: number): void };
  start(when?: number): void;
  stop(when?: number): void;
}

export interface GainLike extends AudioNodeLike {
  gain: {
    setValueAtTime(value: number, startTime: number): void;
    exponentialRampToValueAtTime(value: number, endTime: number): void;
  };
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: unknown;
  resume(): Promise<void> | void;
  createOscillator(): OscillatorLike;
  createGain(): GainLike;
}

export type AudioContextFactory = () => AudioContextLike | null;

function defaultAudioContextFactory(): AudioContextLike | null {
  if (typeof window === "undefined") {
    return null;
  }
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  return Ctor ? (new Ctor() as unknown as AudioContextLike) : null;
}

/**
 * Synthesizes lightweight retro sound effects via Web Audio API with zero external assets.
 */
export class AudioService {
  private muted: boolean;
  private context: AudioContextLike | null = null;
  private readonly createContext: AudioContextFactory;

  constructor(
    initialMuted = false,
    createContext: AudioContextFactory = defaultAudioContextFactory,
  ) {
    this.muted = initialMuted;
    this.createContext = createContext;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public playEat(): void {
    this.playSequence([
      { freq: 523.25, durationSec: 0.06, delaySec: 0, type: "triangle", gain: 0.12 },
      { freq: 783.99, durationSec: 0.08, delaySec: 0.05, type: "triangle", gain: 0.12 },
    ]);
  }

  public playMilestone(): void {
    this.playSequence([
      { freq: 587.33, durationSec: 0.07, delaySec: 0, type: "sine", gain: 0.14 },
      { freq: 783.99, durationSec: 0.07, delaySec: 0.06, type: "sine", gain: 0.14 },
      { freq: 1046.5, durationSec: 0.11, delaySec: 0.12, type: "sine", gain: 0.14 },
    ]);
  }

  public playGameOver(): void {
    this.playSequence([
      { freq: 330, durationSec: 0.12, delaySec: 0, type: "sawtooth", gain: 0.1 },
      { freq: 220, durationSec: 0.18, delaySec: 0.11, type: "sawtooth", gain: 0.1 },
    ]);
  }

  public playElimination(): void {
    this.playSequence([
      { freq: 440, durationSec: 0.08, delaySec: 0, type: "square", gain: 0.09 },
      { freq: 293.66, durationSec: 0.12, delaySec: 0.07, type: "square", gain: 0.09 },
    ]);
  }

  public playVictory(): void {
    this.playSequence([
      { freq: 523.25, durationSec: 0.08, delaySec: 0, type: "triangle", gain: 0.13 },
      { freq: 659.25, durationSec: 0.08, delaySec: 0.07, type: "triangle", gain: 0.13 },
      { freq: 783.99, durationSec: 0.08, delaySec: 0.14, type: "triangle", gain: 0.13 },
      { freq: 1046.5, durationSec: 0.16, delaySec: 0.21, type: "triangle", gain: 0.15 },
    ]);
  }

  private ensureContext(): AudioContextLike | null {
    if (this.muted) {
      return null;
    }
    if (!this.context) {
      try {
        this.context = this.createContext();
      } catch {
        this.context = null;
      }
    }
    if (this.context && this.context.state === "suspended") {
      try {
        void this.context.resume();
      } catch {
        // Ignore resume errors when called outside a user gesture.
      }
    }
    return this.context;
  }

  private playSequence(
    notes: readonly {
      freq: number;
      durationSec: number;
      delaySec: number;
      type: OscillatorType;
      gain: number;
    }[],
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }

    const baseTime = ctx.currentTime;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const startTime = baseTime + note.delaySec;
      const endTime = startTime + note.durationSec;

      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, startTime);

      gainNode.gain.setValueAtTime(note.gain, startTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, endTime);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(endTime);
    }
  }
}
