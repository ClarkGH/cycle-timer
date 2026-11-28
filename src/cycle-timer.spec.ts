// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "./cycle-timer";

let clock = 0;

beforeEach(() => {
  clock = 1000.5;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.spyOn(performance, "now").mockImplementation(() => clock);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Moves the clock and runs any timeouts that came due. */
function advance(ms: number): void {
  clock += ms;
  vi.advanceTimersByTime(ms);
}

function mount(attributes = "") {
  document.body.innerHTML = `<cycle-timer ${attributes}></cycle-timer>`;
  const el = document.querySelector("cycle-timer");
  if (!el?.shadowRoot) throw new Error("not mounted");
  const root = el.shadowRoot;
  const text = (ref: string) =>
    root.querySelector(`[data-ref="${ref}"]`)?.textContent ?? "";
  const button = (name: string) => {
    const found = [...root.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === name,
    );
    if (!found) throw new Error(`no button named "${name}"`);
    return found;
  };
  const readout = () => {
    const found = root.querySelector<HTMLElement>('[data-ref="readout"]');
    if (!found) throw new Error("no readout");
    return found;
  };
  return { el, root, text, button, readout };
}

describe("idle", () => {
  it("shows 30 minutes, ready to start", () => {
    const { text } = mount();
    expect(text("status")).toBe("Ready");
    expect(text("spoken")).toBe("30 minutes remaining");
    expect(text("lead")).toBe("30");
    expect(text("secs")).toBe("00");
    expect(text("captionLead")).toBe("min : ");
    expect(text("primaryLabel")).toBe("Start");
  });

  it("is a group named by its title", () => {
    const { root } = mount();
    const group = root.querySelector('[role="group"][aria-labelledby]');
    const id = group?.getAttribute("aria-labelledby") ?? "";
    expect(root.getElementById(id)?.textContent).toBe("Cycle Timer");
  });

  it("has a named button for every action, in reading order", () => {
    const { root } = mount();
    // jsdom has no Web Audio, so the Sound button is hidden here.
    const names = [...root.querySelectorAll("button")]
      .filter((b) => !b.hidden)
      .map((b) => b.textContent?.trim());
    expect(names).toEqual([
      "Reset",
      "Start",
      "− 1 hr",
      "− 1 min",
      "+ 1 min",
      "+ 1 hr",
    ]);
  });

  it("puts no style attributes in its markup (strict CSP)", () => {
    const { root } = mount();
    expect(root.querySelectorAll("[style]")).toHaveLength(0);
  });
});

describe("the duration attribute", () => {
  it("sets the time in whole seconds", () => {
    const { text } = mount('duration="90"');
    expect(text("spoken")).toBe("1 minute, 30 seconds remaining");
  });

  it.each(["abc", "-5", "1.5", "86400", ""])(
    'falls back to 30 minutes with a warning for "%s"',
    (bad) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const { text } = mount(`duration="${bad}"`);
      expect(text("spoken")).toBe("30 minutes remaining");
      expect(warn).toHaveBeenCalledOnce();
    },
  );

  it("resets a running timer when it changes", () => {
    const { el, text, button } = mount();
    button("Start").click();
    el.setAttribute("duration", "60");
    expect(text("status")).toBe("Ready");
    expect(text("spoken")).toBe("1 minute remaining");
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("running", () => {
  it("counts down once a second", () => {
    const { text, button } = mount();
    button("Start").click();
    expect(text("status")).toBe("Running");
    expect(text("primaryLabel")).toBe("Pause");
    // It wakes 1ms after each second boundary, so the flip is never early.
    advance(1001);
    expect(text("spoken")).toBe("29 minutes, 59 seconds remaining");
    advance(60_000);
    expect(text("spoken")).toBe("28 minutes, 59 seconds remaining");
  });

  it("changes the shown second right as it passes, not late", () => {
    const { text, button } = mount();
    button("Start").click();
    advance(999);
    expect(text("secs")).toBe("00");
    advance(2);
    expect(text("secs")).toBe("59");
  });

  it("swaps the play icon for pause", () => {
    const { root, button } = mount();
    const icon = (ref: string) =>
      root.querySelector<HTMLElement>(`[data-ref="${ref}"]`)?.hidden;
    expect([icon("playIcon"), icon("pauseIcon")]).toEqual([false, true]);
    button("Start").click();
    expect([icon("playIcon"), icon("pauseIcon")]).toEqual([true, false]);
  });

  it("catches up when a hidden tab becomes visible", () => {
    const { text, button } = mount();
    button("Start").click();
    clock += 600_000; // ten minutes pass with no timeouts firing
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(text("spoken")).toBe("20 minutes remaining");
  });

  it("stops ticking when removed from the page, and resumes when put back", () => {
    const { el, text, button } = mount();
    button("Start").click();
    expect(vi.getTimerCount()).toBe(1);
    el.remove();
    expect(vi.getTimerCount()).toBe(0);
    clock += 5000;
    document.body.append(el);
    expect(vi.getTimerCount()).toBe(1);
    expect(text("spoken")).toBe("29 minutes, 55 seconds remaining");
  });
});

describe("pause and reset", () => {
  it("pauses, and the time holds", () => {
    const { text, button } = mount();
    button("Start").click();
    advance(5000);
    button("Pause").click();
    expect(text("status")).toBe("Paused");
    expect(text("primaryLabel")).toBe("Resume");
    expect(text("spoken")).toBe("29 minutes, 55 seconds remaining, paused");
    advance(60_000);
    expect(text("spoken")).toBe("29 minutes, 55 seconds remaining, paused");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("resets to the full time", () => {
    const { text, button } = mount();
    button("Start").click();
    advance(5000);
    button("Reset").click();
    expect(text("status")).toBe("Ready");
    expect(text("spoken")).toBe("30 minutes remaining");
    expect(text("primaryLabel")).toBe("Start");
  });
});

describe("adjusting", () => {
  it("adds an hour, and the readout switches to hours", () => {
    const { text, button, readout } = mount();
    button("+ 1 hr").click();
    expect(text("spoken")).toBe("1 hour, 30 minutes remaining");
    expect(text("lead")).toBe("1:30");
    expect(text("captionLead")).toBe("hr : min : ");
    expect(readout().dataset.size).toBe("hours");
  });

  it("marks the last minute", () => {
    const { button, readout } = mount('duration="61"');
    expect(readout().hasAttribute("data-last-minute")).toBe(false);
    button("− 1 min").click();
    expect(readout().hasAttribute("data-last-minute")).toBe(true);
  });

  it("disables − at zero without losing focus", () => {
    const { root, button, text } = mount('duration="60"');
    const minus = button("− 1 min");
    minus.focus();
    minus.click();
    expect(text("spoken")).toBe("0 seconds remaining");
    expect(minus.getAttribute("aria-disabled")).toBe("true");
    expect(root.activeElement).toBe(minus);
    expect(button("Start").getAttribute("aria-disabled")).toBe("true");
  });

  it("ignores clicks on disabled buttons", () => {
    const { button, text } = mount('duration="0"');
    button("Start").click();
    button("− 1 min").click();
    expect(text("status")).toBe("Ready");
    expect(text("spoken")).toBe("0 seconds remaining");
  });

  it("disables + at the maximum", () => {
    const { button } = mount('duration="86399"');
    expect(button("+ 1 min").getAttribute("aria-disabled")).toBe("true");
    expect(button("+ 1 hr").getAttribute("aria-disabled")).toBe("true");
    expect(button("− 1 min").getAttribute("aria-disabled")).toBe("false");
  });
});

describe("rings and readout boxes", () => {
  const offset = (root: ShadowRoot, ring: string) =>
    Number(
      root
        .querySelector(`[data-ring="${ring}"]`)
        ?.getAttribute("stroke-dashoffset"),
    );
  const seconds = 2 * Math.PI * 146;
  const overall = 2 * Math.PI * 104;

  it("starts with both rings full", () => {
    const { root } = mount();
    expect(offset(root, "seconds")).toBe(0);
    expect(offset(root, "overall")).toBe(0);
  });

  it("empties the rings as time passes", () => {
    const { root, button } = mount();
    button("Start").click();
    advance(1001); // 29:59
    expect(offset(root, "seconds")).toBeCloseTo(seconds * (1 / 60), 1);
    expect(offset(root, "overall")).toBeCloseTo(overall * (1 / 1800), 1);
  });

  it("puts each character in its own fixed-width box", () => {
    const { root, button } = mount();
    button("+ 1 hr").click(); // 1:30
    const lead = root.querySelector('[data-ref="lead"]');
    expect([...(lead?.children ?? [])].map((s) => s.className)).toEqual([
      "d",
      "c",
      "d",
      "d",
    ]);
  });

  it("reuses the boxes, so only changed characters touch the page", () => {
    const { root, button } = mount();
    const secs = root.querySelector('[data-ref="secs"]');
    const before = [...(secs?.children ?? [])];
    button("Start").click();
    advance(1001);
    const after = [...(secs?.children ?? [])];
    expect(after).toHaveLength(2);
    after.forEach((span, i) => expect(span).toBe(before[i]));
    expect(secs?.textContent).toBe("59");
  });
});

describe("time's up", () => {
  it("announces once, offers Restart, and clears on restart", () => {
    const { text, button } = mount('duration="2"');
    button("Start").click();
    expect(text("announce")).toBe("");
    advance(2000);
    expect(text("status")).toBe("Time's up");
    expect(text("announce")).toBe("Time's up, after 2 seconds.");
    expect(text("primaryLabel")).toBe("Restart");
    expect(button("− 1 min").getAttribute("aria-disabled")).toBe("true");
    expect(vi.getTimerCount()).toBe(0);

    button("Restart").click();
    expect(text("announce")).toBe("");
    expect(text("spoken")).toBe("2 seconds remaining");
  });

  it("announces when − 1 min removes the last of the time", () => {
    const { text, button } = mount('duration="45"');
    button("Start").click();
    button("− 1 min").click();
    expect(text("status")).toBe("Time's up");
    expect(text("announce")).toBe("Time's up.");
  });
});

describe("the end chime", () => {
  type Call = { kind: "start" | "stop"; at?: number };
  let calls: Call[];

  // Just enough of Web Audio to see what gets booked and cancelled.
  class FakeParam {
    value = 0;
    setValueAtTime(): void {}
    linearRampToValueAtTime(): void {}
    exponentialRampToValueAtTime(): void {}
  }
  class FakeOscillator {
    type = "";
    frequency = new FakeParam();
    onended: (() => void) | null = null;
    connect<T>(node: T): T {
      return node;
    }
    disconnect(): void {}
    start(at: number): void {
      calls.push({ kind: "start", at });
    }
    stop(at?: number): void {
      calls.push({ kind: "stop", at });
    }
  }
  class FakeAudioContext {
    currentTime = 50;
    state = "running";
    destination = {};
    createOscillator() {
      return new FakeOscillator();
    }
    createGain() {
      return { gain: new FakeParam(), connect: <T>(node: T) => node };
    }
    resume() {
      return Promise.resolve();
    }
  }

  const starts = () => calls.filter((c) => c.kind === "start").map((c) => c.at);
  // A cancel calls stop() with no time; booking calls it with the end time.
  const cancels = () =>
    calls.filter((c) => c.kind === "stop" && c.at === undefined).length;

  beforeEach(() => {
    calls = [];
    vi.stubGlobal("AudioContext", FakeAudioContext);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows a Sound toggle, on by default", () => {
    const { button } = mount();
    expect(button("Sound").hidden).toBe(false);
    expect(button("Sound").getAttribute("aria-pressed")).toBe("true");
  });

  it("books two tones for the moment time runs out", () => {
    const { button } = mount('duration="60"');
    button("Start").click();
    // The audio clock reads 50s, so the end is at 110s.
    expect(starts()).toEqual([110, 110.2]);
  });

  it("cancels on pause and rebooks on resume", () => {
    const { button } = mount('duration="60"');
    button("Start").click();
    advance(10_000);
    button("Pause").click();
    expect(cancels()).toBe(2);
    calls = [];
    button("Resume").click();
    expect(starts()).toEqual([100, 100.2]); // 50 left
  });

  it("moves the booking when time is added", () => {
    const { button } = mount('duration="60"');
    button("Start").click();
    calls = [];
    button("+ 1 min").click();
    expect(cancels()).toBe(2);
    expect(starts()).toEqual([170, 170.2]);
  });

  it("books nothing with sound off, and catches up when turned on", () => {
    const { button } = mount('duration="60"');
    button("Sound").click();
    expect(button("Sound").getAttribute("aria-pressed")).toBe("false");
    button("Start").click();
    expect(starts()).toEqual([]);
    advance(20_000);
    button("Sound").click();
    expect(starts()).toEqual([90, 90.2]); // 40 left
  });

  it("stops a booked chime when sound is turned off", () => {
    const { button } = mount('duration="60"');
    button("Start").click();
    button("Sound").click();
    expect(cancels()).toBe(2);
  });

  it("keeps the Sound button's name the same when toggled", () => {
    const { button } = mount();
    const sound = button("Sound");
    sound.click();
    expect(sound.textContent?.trim()).toBe("Sound");
  });
});
