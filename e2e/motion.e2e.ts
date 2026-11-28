import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

/** Clicks "− 1 min" into the last minute and lists what starts animating. */
async function collapse(page: Page): Promise<string[]> {
  await page.goto("/e2e/fit.html");
  const timer = page.locator('cycle-timer[data-case="collapse"]');
  // Transitions switch on two frames after load.
  await expect(timer.locator("[data-animate]")).toHaveCount(1);
  await timer.getByRole("button", { name: "− 1 min" }).click();
  return timer.evaluate((el) =>
    (el.shadowRoot?.getAnimations() ?? []).map((a) =>
      a instanceof CSSTransition ? a.transitionProperty : "other",
    ),
  );
}

test("the last-minute collapse animates", async ({ page }) => {
  const running = await collapse(page);
  expect(running).toContain("font-size");
  expect(running).toContain("max-width");
});

test("with reduced motion, it swaps instantly", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await collapse(page)).toEqual([]);
});
