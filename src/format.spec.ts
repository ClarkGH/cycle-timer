import { describe, expect, it } from "vitest";
import { MAX_SECONDS } from "./timer";
import {
  doneMessage,
  readout,
  ringFill,
  spokenTime,
  splitSeconds,
} from "./format";

describe("splitSeconds", () => {
  it.each([
    [0, 0, 0, 0],
    [59, 0, 0, 59],
    [60, 0, 1, 0],
    [3599, 0, 59, 59],
    [3600, 1, 0, 0],
    [MAX_SECONDS, 23, 59, 59],
  ])("%i is %i:%i:%i", (total, hours, minutes, seconds) => {
    expect(splitSeconds(total)).toEqual({ hours, minutes, seconds });
  });
});

describe("readout", () => {
  it.each([
    // total, lead, seconds, lastMinute, size, captionLead
    [0, "0", "0", true, "minutes", "min : "],
    [7, "0", "7", true, "minutes", "min : "],
    [59, "0", "59", true, "minutes", "min : "],
    [60, "1", "00", false, "minutes", "min : "],
    [1800, "30", "00", false, "minutes", "min : "],
    [3599, "59", "59", false, "minutes", "min : "],
    [3600, "1:00", "00", false, "hours", "hr : min : "],
    [3942, "1:05", "42", false, "hours", "hr : min : "],
    [35999, "9:59", "59", false, "hours", "hr : min : "],
    [36000, "10:00", "00", false, "long-hours", "hr : min : "],
    [MAX_SECONDS, "23:59", "59", false, "long-hours", "hr : min : "],
  ] as const)(
    "%i shows %s / %s",
    (total, lead, seconds, lastMinute, size, captionLead) => {
      expect(readout(total)).toEqual({
        lead,
        seconds,
        lastMinute,
        size,
        captionLead,
      });
    },
  );
});

describe("spokenTime", () => {
  it.each([
    [0, "0 seconds"],
    [1, "1 second"],
    [60, "1 minute"],
    [61, "1 minute, 1 second"],
    [120, "2 minutes"],
    [3600, "1 hour"],
    [3942, "1 hour, 5 minutes, 42 seconds"],
    [7201, "2 hours, 1 second"],
    [MAX_SECONDS, "23 hours, 59 minutes, 59 seconds"],
  ])("%i is %s", (total, text) => {
    expect(spokenTime(total)).toBe(text);
  });
});

describe("doneMessage", () => {
  it("names the duration", () => {
    expect(doneMessage(1800)).toBe("Time's up, after 30 minutes.");
    expect(doneMessage(5400)).toBe("Time's up, after 1 hour, 30 minutes.");
  });

  it("says just Time's up when all the time was removed", () => {
    expect(doneMessage(0)).toBe("Time's up.");
  });
});

describe("ringFill", () => {
  it("fills the seconds ring at :00 while time is left", () => {
    expect(ringFill(1800, 1800)).toEqual({ seconds: 1, overall: 1 });
  });

  it("follows the seconds of the current minute", () => {
    expect(ringFill(90, 120).seconds).toBe(0.5);
    expect(ringFill(90, 120).overall).toBe(0.75);
  });

  it("is empty at 0", () => {
    expect(ringFill(0, 1800)).toEqual({ seconds: 0, overall: 0 });
  });

  it("is empty for a zero-length timer instead of dividing by 0", () => {
    expect(ringFill(0, 0)).toEqual({ seconds: 0, overall: 0 });
  });

  it("throws if more is left than the whole timer", () => {
    expect(() => ringFill(61, 60)).toThrow(RangeError);
  });
});

describe("bad input", () => {
  it.each([-1, 1.5, MAX_SECONDS + 1, NaN])(
    "every function throws a RangeError for %s",
    (bad) => {
      expect(() => splitSeconds(bad)).toThrow(RangeError);
      expect(() => readout(bad)).toThrow(RangeError);
      expect(() => spokenTime(bad)).toThrow(RangeError);
      expect(() => doneMessage(bad)).toThrow(RangeError);
      expect(() => ringFill(bad, MAX_SECONDS)).toThrow(RangeError);
    },
  );
});
