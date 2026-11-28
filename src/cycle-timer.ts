import { Chime } from "./audio";
import { chimeAction } from "./chime";
import { doneMessage, readout, ringFill, spokenTime } from "./format";
import { CSS } from "./styles";
import type { Status, TimerState } from "./timer";
import {
  MAX_SECONDS,
  adjust,
  createTimer,
  pause,
  remainingAt,
  reset,
  start,
  tick,
} from "./timer";

export const TAG = "cycle-timer";
const DEFAULT_DURATION = 1800;

const PRIMARY_LABEL: Record<Status, string> = {
  idle: "Start",
  running: "Pause",
  paused: "Resume",
  done: "Restart",
};

const STATUS_TEXT: Record<Status, string> = {
  idle: "Ready",
  running: "Running",
  paused: "Paused",
  done: "Time's up",
};

const STEPS = [
  ["− 1 hr", -3600],
  ["− 1 min", -60],
  ["+ 1 min", 60],
  ["+ 1 hr", 3600],
] as const;

const svg = (body: string, fill: boolean) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false" ${
    fill
      ? 'fill="currentColor"'
      : 'fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"'
  }>${body}</svg>`;

const RESET_ICON = svg(
  '<path d="M4 12a8 8 0 1 0 2.34-5.66"></path><path d="M4 4v5h5"></path>',
  false,
);
const PLAY_ICON = svg('<path d="M7 5l12 7-12 7z"></path>', true);
const PAUSE_ICON = svg(
  '<rect x="6" y="5" width="4" height="14"></rect><rect x="14" y="5" width="4" height="14"></rect>',
  true,
);
const SPEAKER = '<path d="M3 9v6h4l5 4V5L7 9z"></path>';
const SOUND_ON_ICON = svg(
  `${SPEAKER}<path d="M16 8.5a5 5 0 0 1 0 7"></path><path d="M18.5 6a8.5 8.5 0 0 1 0 12"></path>`,
  false,
);
const SOUND_OFF_ICON = svg(
  `${SPEAKER}<path d="M16 9l5 6"></path><path d="M21 9l-5 6"></path>`,
  false,
);

/**
 * Ring geometry in the 340×340 viewBox. The overall ring's inner edge
 * (104 − 6 = 98) leaves the 196px hole the readout's fit rules are measured
 * against.
 */
const RING = {
  seconds: { r: 146, width: 36 },
  overall: { r: 104, width: 12 },
} as const;
const circumference = (r: number) => 2 * Math.PI * r;

const ring = (name: string, { r, width }: { r: number; width: number }) => {
  const c = circumference(r).toFixed(2);
  const circle = (cls: string, extra = "") =>
    `<circle class="${cls}" cx="170" cy="170" r="${r}" fill="none" stroke-width="${width}"${extra}></circle>`;
  return (
    circle("track") +
    circle(
      `arc arc-${name}`,
      ` stroke-dasharray="${c}" stroke-dashoffset="${c}" transform="rotate(-90 170 170)" data-ring="${name}"`,
    )
  );
};

// Static markup only: nothing here comes from the page or the user. No
// style="" attributes, so it works under a strict CSP.
const template = document.createElement("template");
template.innerHTML = `
<div class="timer" role="group" aria-labelledby="title" data-ref="timer">
  <p class="title" id="title">Cycle Timer</p>
  <div class="dial">
    <svg viewBox="0 0 340 340" aria-hidden="true" focusable="false">
      ${ring("seconds", RING.seconds)}
      ${ring("overall", RING.overall)}
    </svg>
    <div class="readout" role="timer" aria-atomic="true" data-ref="readout">
      <span class="vh" data-ref="spoken"></span>
      <span class="digits" aria-hidden="true"><span class="lead big" data-ref="lead"></span><span class="lead colon">:</span><span class="secs" data-ref="secs"></span></span>
      <span class="caption" aria-hidden="true"><span class="lead" data-ref="captionLead"></span>sec</span>
    </div>
  </div>
  <p class="status" data-ref="status"></p>
  <div class="controls">
    <button type="button" data-action="reset">${RESET_ICON}Reset</button>
    <button type="button" class="primary" data-action="toggle" data-ref="primary"><span data-ref="playIcon">${PLAY_ICON}</span><span data-ref="pauseIcon">${PAUSE_ICON}</span><span data-ref="primaryLabel"></span></button>
    <button type="button" data-action="sound" data-ref="sound" aria-pressed="true"><span data-ref="soundOnIcon">${SOUND_ON_ICON}</span><span data-ref="soundOffIcon">${SOUND_OFF_ICON}</span>Sound</button>
  </div>
  <div class="adjust" role="group" aria-label="Adjust time">
    ${STEPS.map(([label, delta]) => `<button type="button" data-action="adjust" data-delta="${delta}">${label}</button>`).join("")}
  </div>
  <p class="vh" role="status" data-ref="announce"></p>
</div>`;

// Constructable stylesheets, not <style> tags, so a strict CSP allows them.
let sheet: CSSStyleSheet | null | undefined;
function styles(): CSSStyleSheet | null {
  if (sheet !== undefined) return sheet;
  try {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
  } catch {
    sheet = null; // No constructable stylesheets (e.g. jsdom): unstyled.
  }
  return sheet;
}

const REFS = [
  "readout",
  "spoken",
  "lead",
  "secs",
  "captionLead",
  "status",
  "primary",
  "playIcon",
  "pauseIcon",
  "primaryLabel",
  "announce",
  "timer",
  "sound",
  "soundOnIcon",
  "soundOffIcon",
] as const;
type Refs = Record<(typeof REFS)[number], HTMLElement>;

/** Whole seconds from the attribute, or the default with a warning. */
function parseDuration(value: string | null): number {
  if (value === null) return DEFAULT_DURATION;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed) && Number(trimmed) <= MAX_SECONDS) {
    return Number(trimmed);
  }
  console.warn(
    `<${TAG}>: duration must be whole seconds from 0 to ${MAX_SECONDS}, got "${value}". Using ${DEFAULT_DURATION}.`,
  );
  return DEFAULT_DURATION;
}

/**
 * `<cycle-timer duration="1800">`: a countdown with Start/Pause, Reset and
 * ±1 hour/minute buttons. `duration` is whole seconds (default 1800).
 * Changing it resets the timer.
 */
export class CycleTimer extends HTMLElement {
  static observedAttributes = ["duration"];

  #state: TimerState = createTimer(DEFAULT_DURATION);
  #timeout: ReturnType<typeof setTimeout> | undefined;
  #frame = 0;
  readonly #chime = new Chime();
  #soundOn = true;
  readonly #refs: Refs;
  readonly #adjustButtons: HTMLButtonElement[];
  readonly #rings: Record<keyof typeof RING, SVGCircleElement>;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.append(template.content.cloneNode(true));
    const sheet = styles();
    if (sheet) root.adoptedStyleSheets = [sheet];

    const refs: Partial<Refs> = {};
    for (const name of REFS) {
      const el = root.querySelector<HTMLElement>(`[data-ref="${name}"]`);
      if (!el) throw new Error(`<${TAG}>: template is missing "${name}"`);
      refs[name] = el;
    }
    this.#refs = refs as Refs;
    // No Web Audio, no button: an on/off switch that does nothing would
    // mislead.
    this.#refs.sound.hidden = !Chime.supported;
    this.#adjustButtons = [
      ...root.querySelectorAll<HTMLButtonElement>('[data-action="adjust"]'),
    ];
    const circle = (name: keyof typeof RING) => {
      const el = root.querySelector<SVGCircleElement>(`[data-ring="${name}"]`);
      if (!el) throw new Error(`<${TAG}>: template is missing ring "${name}"`);
      return el;
    };
    this.#rings = { seconds: circle("seconds"), overall: circle("overall") };
    root.addEventListener("click", this.#onClick);
  }

  connectedCallback(): void {
    document.addEventListener("visibilitychange", this.#onVisibilityChange);
    this.#render();
    this.#schedule();
    this.#enableTransitions();
    const state = this.#state;
    if (this.#soundOn && state.status === "running") {
      this.#chime.schedule(state.endsAt);
    }
  }

  disconnectedCallback(): void {
    document.removeEventListener("visibilitychange", this.#onVisibilityChange);
    this.#clearSchedule();
    this.#chime.cancel();
    cancelAnimationFrame(this.#frame);
    this.#refs.timer.removeAttribute("data-animate");
  }

  /**
   * Waits two frames, so the first layout (and Firefox's late container
   * units) settles before anything is allowed to animate.
   */
  #enableTransitions(): void {
    this.#frame = requestAnimationFrame(() => {
      this.#frame = requestAnimationFrame(() => {
        this.#refs.timer.setAttribute("data-animate", "");
      });
    });
  }

  attributeChangedCallback(
    name: string,
    _old: string | null,
    value: string | null,
  ): void {
    if (name === "duration") this.#setState(createTimer(parseDuration(value)));
  }

  #setState(next: TimerState): void {
    if (next === this.#state) return;
    const previous = this.#state;
    this.#state = next;
    if (next.status === "done" && previous.status !== "done") {
      this.#refs.announce.textContent = doneMessage(next.duration);
    } else if (next.status !== "done") {
      this.#refs.announce.textContent = "";
    }
    if (this.#soundOn) {
      const action = chimeAction(previous, next, performance.now());
      if (action.kind === "schedule") this.#chime.schedule(action.at);
      if (action.kind === "cancel") this.#chime.cancel();
    }
    this.#render();
    this.#schedule();
  }

  #toggleSound(): void {
    this.#soundOn = !this.#soundOn;
    const state = this.#state;
    if (!this.#soundOn) {
      this.#chime.cancel();
    } else if (state.status === "running") {
      this.#chime.unlock();
      this.#chime.schedule(state.endsAt);
    }
    this.#render();
  }

  #onClick = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest("button");
    if (!button || button.getAttribute("aria-disabled") === "true") return;
    const state = this.#state;
    const now = performance.now();
    switch (button.dataset.action) {
      case "toggle":
        if (state.status === "running") {
          this.#setState(pause(state, now));
        } else {
          // This click is the gesture browsers require before audio.
          if (this.#soundOn) this.#chime.unlock();
          this.#setState(start(state, now));
        }
        break;
      case "sound":
        this.#toggleSound();
        break;
      case "reset":
        this.#setState(reset(state));
        break;
      case "adjust":
        this.#setState(adjust(state, Number(button.dataset.delta), now));
        break;
    }
  };

  // Hidden tabs slow timers down; catch up as soon as the tab is visible.
  #onVisibilityChange = (): void => {
    if (document.visibilityState === "visible") this.#onTick();
  };

  #onTick = (): void => {
    this.#timeout = undefined;
    const next = tick(this.#state, performance.now());
    if (next === this.#state) {
      this.#render();
      this.#schedule();
    } else {
      this.#setState(next);
    }
  };

  #clearSchedule(): void {
    clearTimeout(this.#timeout);
    this.#timeout = undefined;
  }

  /** Wake just after the shown second changes, rather than polling. */
  #schedule(): void {
    this.#clearSchedule();
    const state = this.#state;
    if (state.status !== "running" || !this.isConnected) return;
    const msLeft = state.endsAt - performance.now();
    const untilNextSecond = ((msLeft % 1000) + 1000) % 1000 || 1000;
    this.#timeout = setTimeout(this.#onTick, untilNextSecond + 1);
  }

  #render(): void {
    const state = this.#state;
    const refs = this.#refs;
    const remaining = remainingAt(state, performance.now());
    const shown = readout(remaining);

    setChars(refs.lead, shown.lead);
    setChars(refs.secs, shown.seconds);
    refs.captionLead.textContent = shown.captionLead;
    refs.readout.dataset.size = shown.size;
    refs.readout.toggleAttribute("data-last-minute", shown.lastMinute);

    const fill = ringFill(remaining, state.duration);
    for (const name of ["seconds", "overall"] as const) {
      const empty = circumference(RING[name].r) * (1 - fill[name]);
      this.#rings[name].setAttribute("stroke-dashoffset", empty.toFixed(2));
    }
    refs.spoken.textContent =
      `${spokenTime(remaining)} remaining` +
      (state.status === "paused" ? ", paused" : "");
    refs.status.textContent = STATUS_TEXT[state.status];

    const running = state.status === "running";
    refs.primaryLabel.textContent = PRIMARY_LABEL[state.status];
    refs.playIcon.hidden = running;
    refs.pauseIcon.hidden = !running;
    // A toggle button keeps its name; aria-pressed says on or off.
    refs.sound.setAttribute("aria-pressed", String(this.#soundOn));
    refs.soundOnIcon.hidden = !this.#soundOn;
    refs.soundOffIcon.hidden = this.#soundOn;
    const nothingToStart =
      state.status === "done" ? state.duration === 0 : remaining === 0;
    setDisabled(refs.primary, !running && nothingToStart);

    for (const button of this.#adjustButtons) {
      const delta = Number(button.dataset.delta);
      setDisabled(
        button,
        delta < 0 ? remaining === 0 : remaining >= MAX_SECONDS,
      );
    }
  }
}

/**
 * One fixed-width box per character (".d" digit, ".c" colon), reusing the
 * spans already there so only changed characters touch the DOM.
 */
function setChars(container: HTMLElement, text: string): void {
  [...text].forEach((ch, i) => {
    let span = container.children.item(i);
    if (!span) {
      span = document.createElement("span");
      container.append(span);
    }
    if (span.textContent !== ch) span.textContent = ch;
    span.className = ch === ":" ? "c" : "d";
  });
  while (container.children.length > text.length) {
    container.lastElementChild?.remove();
  }
}

// aria-disabled, not disabled: a disabled button drops focus, which would
// lose a keyboard user's place when "− 1 min" reaches zero.
function setDisabled(button: HTMLElement, disabled: boolean): void {
  button.setAttribute("aria-disabled", String(disabled));
}

if (!customElements.get(TAG)) customElements.define(TAG, CycleTimer);

declare global {
  interface HTMLElementTagNameMap {
    "cycle-timer": CycleTimer;
  }
}
