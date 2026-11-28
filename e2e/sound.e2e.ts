import { expect, test } from "@playwright/test";

declare global {
  interface Window {
    booked: { start: number; now: number }[];
  }
}

test.beforeEach(async ({ page }) => {
  // Record each tone's start time next to the audio clock's time, without
  // changing how Web Audio behaves.
  await page.addInitScript(() => {
    window.booked = [];
    // start() is inherited from AudioScheduledSourceNode, so shadow it on
    // OscillatorNode and hand off to the original.
    OscillatorNode.prototype.start = function (when?: number) {
      window.booked.push({ start: when ?? 0, now: this.context.currentTime });
      AudioScheduledSourceNode.prototype.start.call(this, when);
    };
  });
});

test("books the chime for when time runs out, with no errors", async ({
  page,
}) => {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") problems.push(m.text());
  });
  page.on("pageerror", (e) => problems.push(e.message));

  await page.goto("/e2e/fit.html");
  const timer = page.locator('cycle-timer[data-case="last-minute"]'); // 59s
  await timer.getByRole("button", { name: "Start" }).click();

  const booked = await page.evaluate(() => window.booked);
  expect(booked).toHaveLength(2);
  // Booked ~59s ahead on the audio clock, the second tone 0.2s later.
  expect(booked[0].start - booked[0].now).toBeGreaterThan(58);
  expect(booked[0].start - booked[0].now).toBeLessThanOrEqual(59.1);
  expect(booked[1].start - booked[0].start).toBeCloseTo(0.2, 5);

  await timer.getByRole("button", { name: "Pause" }).click();
  await timer.getByRole("button", { name: "Sound" }).click();
  await expect(timer.getByRole("button", { name: "Sound" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(problems).toEqual([]);
});
