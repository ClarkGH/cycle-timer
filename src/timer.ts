/** The longest timer, 23:59:59, in seconds. */
export const MAX_SECONDS = 86_399;

/**
 * A countdown. Durations are whole seconds. `now` and `endsAt` are
 * milliseconds from a monotonic clock (`performance.now()`), so changing the
 * system clock can't skip or stretch the time.
 *
 * Each status carries only what it needs, so there's no stale "remaining"
 * while running: it's always worked out from `endsAt`. Paused keeps
 * milliseconds, not whole seconds, so pausing never gives back the
 * part-second already used.
 */
export type TimerState =
  | { readonly status: "idle"; readonly duration: number }
  | {
      readonly status: "running";
      readonly duration: number;
      readonly endsAt: number;
    }
  | {
      readonly status: "paused";
      readonly duration: number;
      readonly remainingMs: number;
    }
  | { readonly status: "done"; readonly duration: number };

export type Status = TimerState["status"];

/** Throws a RangeError unless `value` is whole seconds in 0..MAX_SECONDS. */
export function assertSeconds(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0 || value > MAX_SECONDS) {
    throw new RangeError(
      `${name} must be whole seconds from 0 to ${MAX_SECONDS}, got ${value}`,
    );
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * An idle timer. Throws a RangeError unless `duration` is a whole number
 * from 0 to MAX_SECONDS.
 */
export function createTimer(duration: number): TimerState {
  assertSeconds(duration, "duration");
  return { status: "idle", duration };
}

/** Milliseconds left while running, never below 0. */
function msLeft(endsAt: number, now: number): number {
  // Round to whole milliseconds: floating-point noise like 60000.0000001
  // would otherwise round up to an extra second.
  return Math.max(0, Math.round(endsAt - now));
}

/** Whole seconds left, rounded up, so 0 means finished. */
export function remainingAt(state: TimerState, now: number): number {
  switch (state.status) {
    case "idle":
      return state.duration;
    case "paused":
      return Math.ceil(state.remainingMs / 1000);
    case "done":
      return 0;
    case "running":
      return Math.ceil(msLeft(state.endsAt, now) / 1000);
  }
}

/**
 * Running becomes done once no time is left. Otherwise returns the same
 * object, so the caller can skip a render.
 */
export function tick(state: TimerState, now: number): TimerState {
  if (state.status === "running" && remainingAt(state, now) === 0) {
    return { status: "done", duration: state.duration };
  }
  return state;
}

/**
 * Idle or paused becomes running. Done starts again from the full duration.
 * Returns the same object when already running or when there's no time to
 * count.
 */
export function start(state: TimerState, now: number): TimerState {
  if (state.status === "running") return state;
  const ms =
    state.status === "paused" ? state.remainingMs : state.duration * 1000;
  if (ms === 0) return state;
  return { status: "running", duration: state.duration, endsAt: now + ms };
}

/**
 * Running becomes paused, keeping what's left. Otherwise a no-op. Pausing
 * after time ran out, before a tick noticed, gives done.
 */
export function pause(state: TimerState, now: number): TimerState {
  if (state.status !== "running") return state;
  const remainingMs = msLeft(state.endsAt, now);
  if (remainingMs === 0) return { status: "done", duration: state.duration };
  return { status: "paused", duration: state.duration, remainingMs };
}

/** Any status goes back to idle at the full duration. */
export function reset(state: TimerState): TimerState {
  if (state.status === "idle") return state;
  return { status: "idle", duration: state.duration };
}

/**
 * Adds time, or removes it when `deltaSeconds` is negative. The result is
 * clamped to 0..MAX_SECONDS, and a change that clamps to nothing returns the
 * same object.
 *
 * - Idle or done: sets a new duration and becomes idle.
 * - Running or paused: changes what's left. The duration changes by the same
 *   amount, but never drops below what's left, so the progress ring stays
 *   true. Reaching 0 this way becomes done.
 *
 * Throws a RangeError unless `deltaSeconds` is a whole number.
 */
export function adjust(
  state: TimerState,
  deltaSeconds: number,
  now: number,
): TimerState {
  if (!Number.isInteger(deltaSeconds)) {
    throw new RangeError(
      `deltaSeconds must be a whole number, got ${deltaSeconds}`,
    );
  }
  const remaining = remainingAt(state, now);
  const next = clamp(remaining + deltaSeconds, 0, MAX_SECONDS);
  if (next === remaining) return state;

  if (state.status === "idle" || state.status === "done") {
    return { status: "idle", duration: next };
  }

  const applied = next - remaining;
  const duration = clamp(state.duration + applied, next, MAX_SECONDS);
  if (next === 0) return { status: "done", duration };
  // Shift by whole seconds instead of restarting from `now`, so the
  // part-second already counted isn't given back.
  if (state.status === "paused") {
    return {
      status: "paused",
      duration,
      remainingMs: state.remainingMs + applied * 1000,
    };
  }
  return {
    status: "running",
    duration,
    endsAt: state.endsAt + applied * 1000,
  };
}
