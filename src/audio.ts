/** Two rising triangle tones (A5, then E6), about half a second in all. */
const TONES = [
  { frequency: 880, offset: 0 },
  { frequency: 1318.5, offset: 0.2 },
] as const;
const TONE_LENGTH = 0.35; // seconds
const VOLUME = 0.15;

/**
 * The end chime, booked ahead on the audio clock. Browsers only allow audio
 * after a user gesture, so call `unlock()` from a click before `schedule()`.
 * Every method is safe to call when audio isn't available: it does nothing.
 */
export class Chime {
  #context: AudioContext | null = null;
  #oscillators: OscillatorNode[] = [];

  static get supported(): boolean {
    return typeof AudioContext === "function";
  }

  /** Creates or wakes the audio context. Call it inside a click handler. */
  unlock(): void {
    if (!Chime.supported) return;
    try {
      this.#context ??= new AudioContext();
    } catch {
      return; // No audio device, or the browser refused.
    }
    if (this.#context.state === "suspended") {
      this.#context.resume().catch(() => {
        // Still blocked: the chime stays silent, the visual cues remain.
      });
    }
  }

  /** Plays at a performance.now() time. A time already past plays now. */
  schedule(at: number): void {
    const context = this.#context;
    if (!context) return;
    this.cancel();
    const start =
      context.currentTime + Math.max(0, (at - performance.now()) / 1000);

    for (const { frequency, offset } of TONES) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const t = start + offset;
      oscillator.type = "triangle";
      oscillator.frequency.value = frequency;
      // A soft attack and an exponential fade, so the tones don't click.
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(VOLUME, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + TONE_LENGTH);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(t);
      oscillator.stop(t + TONE_LENGTH + 0.02);
      oscillator.onended = () => {
        this.#oscillators = this.#oscillators.filter((o) => o !== oscillator);
      };
      this.#oscillators.push(oscillator);
    }
  }

  /** Stops anything booked or playing. */
  cancel(): void {
    for (const oscillator of this.#oscillators) {
      oscillator.onended = null;
      oscillator.stop();
      oscillator.disconnect();
    }
    this.#oscillators = [];
  }
}
