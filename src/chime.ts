import type { TimerState } from "./timer";

/**
 * What to do with the end chime after a state change. `at` is a
 * performance.now() time; the audio side converts it to the audio clock.
 */
export type ChimeAction =
  | { readonly kind: "schedule"; readonly at: number }
  | { readonly kind: "cancel" }
  | { readonly kind: "keep" };

const KEEP: ChimeAction = { kind: "keep" };
const CANCEL: ChimeAction = { kind: "cancel" };

/**
 * The chime is booked ahead, for the moment the time runs out, so it plays
 * on time even when a hidden tab delays our ticks.
 *
 * - Running with a new end time: book it for then.
 * - Running out: it's already booked and playing, so keep it. But if the
 *   last of the time was removed early, play it now.
 * - Pausing or resetting: cancel it.
 */
export function chimeAction(
  previous: TimerState,
  next: TimerState,
  now: number,
): ChimeAction {
  if (next.status === "running") {
    const same =
      previous.status === "running" && previous.endsAt === next.endsAt;
    return same ? KEEP : { kind: "schedule", at: next.endsAt };
  }
  if (next.status === "done") {
    if (previous.status !== "running") return KEEP;
    return previous.endsAt <= now ? KEEP : { kind: "schedule", at: now };
  }
  // Idle or paused.
  return previous.status === "running" || previous.status === "done"
    ? CANCEL
    : KEEP;
}
