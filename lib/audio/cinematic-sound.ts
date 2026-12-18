/**
 * Original synthesised sound design for the ScholarMind first-run experience.
 *
 * Every sound is generated with the Web Audio API — no audio files, nothing
 * copyrighted, nothing to download. Gain levels are deliberately low and the
 * envelopes are soft, so the sound enhances the moment rather than demanding
 * attention.
 *
 * Browser rules respected:
 *   - nothing plays until `enable()` is called from a real user gesture
 *   - sound starts muted; `Enable sound` explicitly opts in
 *   - the preference is remembered in localStorage
 *   - unsupported browsers silently get a silent (but complete) experience
 */

export type CinematicSoundName = "swell" | "chime" | "portal" | "page" | "complete";

const STORAGE_KEY = "scholarmind_intro_sound";

export type SoundPreference = "on" | "off";

export function readSoundPreference(): SoundPreference | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "on" || stored === "off") return stored;
  } catch {
    // private mode / storage disabled
  }
  return null;
}

export function writeSoundPreference(value: SoundPreference): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // ignore
  }
}

function audioContextCtor(): typeof AudioContext | undefined {
  if (typeof window === "undefined") return undefined;
  const castWindow = window as unknown as { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? castWindow.webkitAudioContext;
}

export class CinematicSoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = false;

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** Must be called from inside a user gesture (click / tap / key). */
  enable(): boolean {
    const Ctor = audioContextCtor();
    if (!Ctor) return false;

    if (!this.ctx) {
      try {
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.55;
        this.master.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
        this.master = null;
        return false;
      }
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => undefined);
    }

    this.enabled = true;
    return true;
  }

  disable(): void {
    this.enabled = false;
  }

  dispose(): void {
    this.enabled = false;
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
  }

  play(name: CinematicSoundName): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    if (this.ctx.state !== "running") {
      void this.ctx.resume().catch(() => undefined);
    }

    try {
      switch (name) {
        case "chime":
          this.starburstChime();
          break;
        case "swell":
          this.openingSwell();
          break;
        case "portal":
          this.portalActivation();
          break;
        case "page":
          this.pageTurn();
          break;
        case "complete":
          this.completionChime();
          break;
      }
    } catch {
      // A failed sound must never break the experience.
    }
  }

  /* ---------------------------------------------------------------- */
  /* Building blocks                                                   */
  /* ---------------------------------------------------------------- */

  private tone(options: {
    frequency: number;
    type: OscillatorType;
    startOffset?: number;
    duration: number;
    peak: number;
    glideTo?: number;
  }): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;

    const start = ctx.currentTime + (options.startOffset ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = options.type;
    osc.frequency.setValueAtTime(options.frequency, start);
    if (options.glideTo) {
      osc.frequency.exponentialRampToValueAtTime(options.glideTo, start + options.duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(options.peak, start + Math.min(0.09, options.duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + options.duration);

    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + options.duration + 0.05);
  }

  private noise(options: {
    filterType: BiquadFilterType;
    frequency: number;
    q: number;
    startOffset?: number;
    attack: number;
    hold: number;
    release: number;
    peak: number;
  }): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;

    if (!this.noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 1.5);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) {
        data[index] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    const start = ctx.currentTime + (options.startOffset ?? 0);
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = options.filterType;
    filter.frequency.setValueAtTime(options.frequency, start);
    filter.Q.value = options.q;

    const gain = ctx.createGain();
    const total = options.attack + options.hold + options.release;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(options.peak, start + options.attack);
    gain.gain.setValueAtTime(options.peak, start + options.attack + options.hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + total);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
    source.stop(start + total + 0.05);
  }

  /* ---------------------------------------------------------------- */
  /* The five original effects                                         */
  /* ---------------------------------------------------------------- */

  /** Small starburst activation — two soft partials, quick decay. */
  private starburstChime(): void {
    this.tone({ frequency: 784, type: "sine", duration: 1.1, peak: 0.06 });
    this.tone({ frequency: 1175, type: "sine", duration: 0.9, peak: 0.035, startOffset: 0.03 });
    this.tone({ frequency: 1568, type: "sine", duration: 0.6, peak: 0.018, startOffset: 0.06 });
  }

  /** Soft cinematic opening swell — a warm pad rising under filtered air. */
  private openingSwell(): void {
    this.tone({ frequency: 110, type: "sine", duration: 3.2, peak: 0.07, glideTo: 130 });
    this.tone({ frequency: 165, type: "sine", duration: 3.0, peak: 0.045, glideTo: 196, startOffset: 0.1 });
    this.tone({ frequency: 330, type: "triangle", duration: 2.4, peak: 0.02, startOffset: 0.4 });
    this.noise({ filterType: "lowpass", frequency: 620, q: 0.7, attack: 1.1, hold: 0.8, release: 1.4, peak: 0.035 });
  }

  /** Gentle portal activation — a small upward glide with shimmer. */
  private portalActivation(): void {
    this.tone({ frequency: 220, type: "sine", duration: 1.1, peak: 0.055, glideTo: 330 });
    this.tone({ frequency: 660, type: "sine", duration: 0.9, peak: 0.025, startOffset: 0.12, glideTo: 990 });
    this.noise({ filterType: "bandpass", frequency: 1400, q: 1.6, attack: 0.18, hold: 0.1, release: 0.6, peak: 0.016 });
  }

  /** Soft page-turn / book interaction — a short filtered brush. */
  private pageTurn(): void {
    this.noise({ filterType: "bandpass", frequency: 1900, q: 0.9, attack: 0.05, hold: 0.02, release: 0.22, peak: 0.05 });
    this.tone({ frequency: 520, type: "sine", duration: 0.12, peak: 0.012, startOffset: 0.02 });
  }

  /** Small completion chime when moving between stages — three rising notes. */
  private completionChime(): void {
    this.tone({ frequency: 523.25, type: "triangle", duration: 0.34, peak: 0.05 });
    this.tone({ frequency: 659.25, type: "triangle", duration: 0.34, peak: 0.045, startOffset: 0.13 });
    this.tone({ frequency: 783.99, type: "sine", duration: 0.62, peak: 0.045, startOffset: 0.26 });
  }
}
