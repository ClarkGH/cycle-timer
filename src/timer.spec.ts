import { describe, expect, it } from "vitest";
import type { TimerState } from "./timer";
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

// performance.now() is fractional milliseconds, so the tests are too.
const T0 = 1234.5678;
const sec = (n: number) => n * 1000;

describe("createTimer", () => {
  it("starts idle at the given duration", () => {
    expect(createTimer(1800)).toEqual({ status: "idle", duration: 1800 });
  });

  it("accepts 0 and the maximum", () => {
    expect(createTimer(0).duration).toBe(0);
    expect(createTimer(MAX_SECONDS).duration).toBe(MAX_SECONDS);
  });

  it.each([-1, 1.5, MAX_SECONDS + 1, NaN, Infinity])(
    "throws a RangeError for %s",
    (bad) => {
      expect(() => createTimer(bad)).toThrow(RangeError);
    },
  );
});

describe("remainingAt", () => {
  it("is the full duration right after starting", () => {
    expect(remainingAt(start(createTimer(60), T0), T0)).toBe(60);
  });

  it("rounds up, so a sliver of a second still shows as 1", () => {
    const running = start(createTimer(60), T0);
    expect(remainingAt(running, T0 + sec(59) + 1)).toBe(1);
    expect(remainingAt(running, T0 + sec(60))).toBe(0);
  });

  it("ignores floating-point noise in the clock", () => {
    // 0.1 + 0.2 style error: a hair over 60s must not read as 61.
    const running: TimerState = {
      status: "running",
      duration: 60,
      endsAt: 0.30000000000000004 + sec(60),
    };
    expect(remainingAt(running, 0.3)).toBe(60);
  });

  it("never goes below 0", () => {
    const running = start(createTimer(10), T0);
    expect(remainingAt(running, T0 + sec(3600))).toBe(0);
  });

  it("is 0 when done", () => {
    expect(remainingAt({ status: "done", duration: 60 }, T0)).toBe(0);
  });
});

describe("counting down", () => {
  it("doesn't drift over a long run of irregular ticks", () => {
    let state = start(createTimer(MAX_SECONDS), T0);
    let now = T0;
    // Ticks that arrive late and unevenly, like a busy page's timers.
    for (let i = 0; i < 5000; i++) {
      now += 997 + (i % 7) * 3.3;
      state = tick(state, now);
    }
    const elapsed = now - T0;
    expect(remainingAt(state, now)).toBe(
      Math.ceil((sec(MAX_SECONDS) - elapsed) / 1000),
    );
  });

  it("catches up after a background tab skips 10 minutes of ticks", () => {
    const state = start(createTimer(1800), T0);
    const later = tick(state, T0 + sec(600));
    expect(later).toBe(state); // still running, nothing to redraw
    expect(remainingAt(later, T0 + sec(600))).toBe(1200);
  });

  it("finishes on the first tick after time is up, however late", () => {
    const state = start(createTimer(60), T0);
    expect(tick(state, T0 + sec(3600))).toEqual({
      status: "done",
      duration: 60,
    });
  });

  it("returns the same object for ticks that change nothing", () => {
    const idle = createTimer(60);
    expect(tick(idle, T0)).toBe(idle);
    const running = start(idle, T0);
    expect(tick(running, T0 + sec(1))).toBe(running);
  });
});

describe("start", () => {
  it("does nothing at 0", () => {
    const empty = createTimer(0);
    expect(start(empty, T0)).toBe(empty);
  });

  it("does nothing when already running", () => {
    const running = start(createTimer(60), T0);
    expect(start(running, T0 + sec(5))).toBe(running);
  });

  it("resumes a paused timer from what was left", () => {
    const paused = pause(start(createTimer(60), T0), T0 + sec(20));
    const resumed = start(paused, T0 + sec(500));
    expect(remainingAt(resumed, T0 + sec(500))).toBe(40);
  });

  it("restarts a done timer from the full duration", () => {
    const restarted = start({ status: "done", duration: 90 }, T0);
    expect(restarted.status).toBe("running");
    expect(remainingAt(restarted, T0)).toBe(90);
  });
});

describe("pause", () => {
  it("keeps what's left", () => {
    const paused = pause(start(createTimer(60), T0), T0 + sec(15));
    expect(paused).toEqual({
      status: "paused",
      duration: 60,
      remainingMs: 45_000,
    });
  });

  it("keeps the part-second, and shows it rounded up", () => {
    const paused = pause(start(createTimer(60), T0), T0 + sec(15) + 400);
    expect(paused).toMatchObject({ remainingMs: 44_600 });
    expect(remainingAt(paused, T0)).toBe(45);
  });

  it("gives done if time ran out before a tick noticed", () => {
    const running = start(createTimer(60), T0);
    expect(pause(running, T0 + sec(61)).status).toBe("done");
  });

  it("does nothing unless running", () => {
    const idle = createTimer(60);
    expect(pause(idle, T0)).toBe(idle);
  });

  it("survives quick start/pause presses without losing time", () => {
    let state = createTimer(60);
    let now = T0;
    for (let i = 0; i < 20; i++) {
      state = start(state, now);
      now += 100;
      state = pause(state, now);
      now += 5000; // paused time doesn't count
    }
    // 20 × 0.1s running = 2s used.
    state = start(state, now);
    expect(remainingAt(state, now + sec(57) + 1)).toBe(1);
    expect(remainingAt(state, now + sec(58))).toBe(0);
  });
});

describe("reset", () => {
  it.each<TimerState>([
    { status: "running", duration: 60, endsAt: T0 },
    { status: "paused", duration: 60, remainingMs: 12_000 },
    { status: "done", duration: 60 },
  ])("goes back to idle at the full duration from $status", (state) => {
    expect(reset(state)).toEqual({ status: "idle", duration: 60 });
  });

  it("returns the same object when already idle", () => {
    const idle = createTimer(60);
    expect(reset(idle)).toBe(idle);
  });
});

describe("adjust", () => {
  it("sets a new duration when idle", () => {
    expect(adjust(createTimer(1800), 60, T0)).toEqual({
      status: "idle",
      duration: 1860,
    });
  });

  it("sets a new time after done, and goes idle", () => {
    expect(adjust({ status: "done", duration: 1800 }, 60, T0)).toEqual({
      status: "idle",
      duration: 60,
    });
  });

  it("can't go below 0 or above the maximum", () => {
    expect(adjust(createTimer(30), -60, T0)).toEqual({
      status: "idle",
      duration: 0,
    });
    expect(adjust(createTimer(MAX_SECONDS - 10), 3600, T0)).toEqual({
      status: "idle",
      duration: MAX_SECONDS,
    });
  });

  it("returns the same object when clamping leaves nothing to change", () => {
    const empty = createTimer(0);
    expect(adjust(empty, -60, T0)).toBe(empty);
    const full = createTimer(MAX_SECONDS);
    expect(adjust(full, 60, T0)).toBe(full);
    const done: TimerState = { status: "done", duration: 60 };
    expect(adjust(done, -60, T0)).toBe(done);
  });

  it("moves what's left and the duration together while paused", () => {
    const paused: TimerState = {
      status: "paused",
      duration: 1800,
      remainingMs: 600_000,
    };
    expect(adjust(paused, 3600, T0)).toEqual({
      status: "paused",
      duration: 5400,
      remainingMs: 4_200_000,
    });
    expect(adjust(paused, -60, T0)).toEqual({
      status: "paused",
      duration: 1740,
      remainingMs: 540_000,
    });
  });

  it("keeps a paused part-second when adjusting", () => {
    const paused: TimerState = {
      status: "paused",
      duration: 1800,
      remainingMs: 59_600, // shows 60
    };
    expect(adjust(paused, 60, T0)).toMatchObject({ remainingMs: 119_600 });
  });

  it("never leaves the duration below what's left", () => {
    // 10 minutes in, add an hour near the cap: the duration clamps at the
    // max, and what's left can't pass it.
    const paused: TimerState = {
      status: "paused",
      duration: MAX_SECONDS,
      remainingMs: sec(MAX_SECONDS - 600),
    };
    const added = adjust(paused, 3600, T0);
    expect(added).toEqual({
      status: "paused",
      duration: MAX_SECONDS,
      remainingMs: sec(MAX_SECONDS),
    });
  });

  it("shifts the end time while running, keeping the part-second", () => {
    const running = start(createTimer(60), T0);
    const now = T0 + 400; // 59.6s left, shows 60
    const added = adjust(running, 60, now);
    expect(added.status).toBe("running");
    expect(remainingAt(added, now)).toBe(120);
    // Exactly 60s more than before, not 60.4.
    expect(remainingAt(added, T0 + sec(120))).toBe(0);
    expect(remainingAt(added, T0 + sec(120) - 1)).toBe(1);
  });

  it("finishes when removing the last of the time", () => {
    const paused: TimerState = {
      status: "paused",
      duration: 1800,
      remainingMs: 45_000,
    };
    expect(adjust(paused, -60, T0)).toEqual({
      status: "done",
      duration: 1755,
    });
    const running = start(createTimer(1800), T0);
    expect(adjust(running, -3600, T0).status).toBe("done");
  });

  it.each([1.5, NaN, Infinity])("throws a RangeError for %s", (bad) => {
    expect(() => adjust(createTimer(60), bad, T0)).toThrow(RangeError);
  });
});
