// Every function here takes whole seconds from 0 to MAX_SECONDS and throws a
// RangeError for anything else.
import { assertSeconds } from "./timer";

export interface TimeParts {
  readonly hours: number;
  readonly minutes: number;
  readonly seconds: number;
}

export function splitSeconds(total: number): TimeParts {
  assertSeconds(total, "total");
  return {
    hours: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/**
 * Readout size steps, so the widest value fits inside the inner ring
 * (measured with TR2N): 64/28px, 48/22px, 40/18px.
 */
export type ReadoutSize = "minutes" | "hours" | "long-hours";

export interface Readout {
  /** The big part: "30", "1:05" or "12:00". Hidden in the last minute. */
  readonly lead: string;
  /** "07" next to the lead, or "7" alone in the last minute. */
  readonly seconds: string;
  /** Under a minute left: only the seconds show. */
  readonly lastMinute: boolean;
  readonly size: ReadoutSize;
  /** The caption before "sec": "min : " or "hr : min : ". */
  readonly captionLead: string;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function readout(total: number): Readout {
  const { hours, minutes, seconds } = splitSeconds(total);
  const lastMinute = total < 60;
  let size: ReadoutSize = "minutes";
  if (hours >= 10) size = "long-hours";
  else if (hours >= 1) size = "hours";
  return {
    lead: hours ? `${hours}:${pad(minutes)}` : String(minutes),
    seconds: lastMinute ? String(seconds) : pad(seconds),
    lastMinute,
    size,
    captionLead: hours ? "hr : min : " : "min : ",
  };
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** For screen readers: "1 hour, 5 minutes, 42 seconds", or "0 seconds". */
export function spokenTime(total: number): string {
  const { hours, minutes, seconds } = splitSeconds(total);
  const parts: string[] = [];
  if (hours) parts.push(plural(hours, "hour"));
  if (minutes) parts.push(plural(minutes, "minute"));
  if (seconds || parts.length === 0) parts.push(plural(seconds, "second"));
  return parts.join(", ");
}

/**
 * The one announcement when time runs out: "Time's up, after 30 minutes."
 * Just "Time's up." when the duration is 0 (all the time was removed).
 */
export function doneMessage(duration: number): string {
  assertSeconds(duration, "duration");
  if (duration === 0) return "Time's up.";
  return `Time's up, after ${spokenTime(duration)}.`;
}

/** How full each ring is, from 0 to 1. */
export interface RingFill {
  /** Seconds of the current minute. Full at :00 while time is left. */
  readonly seconds: number;
  /** What's left of the whole timer. 0 when the duration is 0. */
  readonly overall: number;
}

/** Throws a RangeError if `remaining` is more than `duration`. */
export function ringFill(remaining: number, duration: number): RingFill {
  assertSeconds(remaining, "remaining");
  assertSeconds(duration, "duration");
  if (remaining > duration) {
    throw new RangeError(
      `remaining (${remaining}) can't be more than duration (${duration})`,
    );
  }
  const secondsOfMinute = remaining % 60;
  let seconds = secondsOfMinute / 60;
  if (remaining > 0 && secondsOfMinute === 0) seconds = 1;
  return {
    seconds,
    overall: duration === 0 ? 0 : remaining / duration,
  };
}
