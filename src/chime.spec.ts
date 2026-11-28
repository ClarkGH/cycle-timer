import { describe, expect, it } from "vitest";
import { chimeAction } from "./chime";
import type { TimerState } from "./timer";
import { adjust, createTimer, pause, reset, start, tick } from "./timer";

const T0 = 1000.25;
const sec = (n: number) => n * 1000;

describe("chimeAction", () => {
  it("books the chime for the end when starting", () => {
    const idle = createTimer(60);
    const running = start(idle, T0);
    expect(chimeAction(idle, running, T0)).toEqual({
      kind: "schedule",
      at: T0 + sec(60),
    });
  });

  it("books it again when resuming, for the new end", () => {
    const paused = pause(start(createTimer(60), T0), T0 + sec(10));
    const resumed = start(paused, T0 + sec(100));
    expect(chimeAction(paused, resumed, T0 + sec(100))).toEqual({
      kind: "schedule",
      at: T0 + sec(150),
    });
  });

  it("moves it when time is added while running", () => {
    const running = start(createTimer(60), T0);
    const added = adjust(running, 60, T0 + sec(5));
    expect(chimeAction(running, added, T0 + sec(5))).toEqual({
      kind: "schedule",
      at: T0 + sec(120),
    });
  });

  it("leaves it alone on ticks that change nothing", () => {
    const running = start(createTimer(60), T0);
    expect(chimeAction(running, running, T0 + sec(1))).toEqual({
      kind: "keep",
    });
  });

  it("lets a booked chime play when time runs out", () => {
    const running = start(createTimer(60), T0);
    const done = tick(running, T0 + sec(61));
    expect(chimeAction(running, done, T0 + sec(61))).toEqual({
      kind: "keep",
    });
  });

  it("plays it now when the last of the time is removed early", () => {
    const running = start(createTimer(60), T0);
    const now = T0 + sec(20);
    const done = adjust(running, -60, now);
    expect(done.status).toBe("done");
    expect(chimeAction(running, done, now)).toEqual({
      kind: "schedule",
      at: now,
    });
  });

  it.each<[string, (s: TimerState) => TimerState]>([
    ["pausing", (s) => pause(s, T0 + sec(5))],
    ["resetting", (s) => reset(s)],
  ])("cancels it when %s", (_name, change) => {
    const running = start(createTimer(60), T0);
    expect(chimeAction(running, change(running), T0 + sec(5))).toEqual({
      kind: "cancel",
    });
  });

  it("cuts off a chime still playing when reset after time's up", () => {
    const done: TimerState = { status: "done", duration: 60 };
    expect(chimeAction(done, reset(done), T0)).toEqual({ kind: "cancel" });
  });

  it("does nothing while idle or paused", () => {
    const idle = createTimer(60);
    expect(chimeAction(idle, adjust(idle, 60, T0), T0)).toEqual({
      kind: "keep",
    });
    const paused: TimerState = {
      status: "paused",
      duration: 60,
      remainingMs: 30_000,
    };
    expect(chimeAction(paused, adjust(paused, 60, T0), T0)).toEqual({
      kind: "keep",
    });
  });
});
