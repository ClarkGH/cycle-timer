import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** axe violations inside the timer, as "rule: targets" lines. */
async function axe(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page })
    .include("cycle-timer")
    .withTags(WCAG)
    .analyze();
  return violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
  );
}

const timer = (page: Page) => page.locator("cycle-timer");
const status = (page: Page) =>
  timer(page).evaluate(
    (el) => el.shadowRoot?.querySelector('[data-ref="status"]')?.textContent,
  );

for (const theme of ["cycle", "dark", "light"]) {
  for (const width of [1280, 320]) {
    test(`axe finds nothing in any state: ${theme} theme, ${width}px`, async ({
      page,
    }) => {
      // No transitions, so axe never measures a color mid-fade.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.clock.install();
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/e2e/a11y.html?theme=${theme}`);

      expect(await axe(page), "idle").toEqual([]);
      await timer(page).getByRole("button", { name: "Start" }).click();
      expect(await axe(page), "running").toEqual([]);
      await timer(page).getByRole("button", { name: "Pause" }).click();
      expect(await axe(page), "paused").toEqual([]);
      await timer(page).getByRole("button", { name: "Resume" }).click();
      await page.clock.fastForward(10_000); // 55s left
      expect(await axe(page), "last minute").toEqual([]);
      await page.clock.fastForward(60_000);
      expect(await status(page)).toBe("Time's up");
      expect(await axe(page), "time's up").toEqual([]);
    });
  }
}

test("reflows at 400% zoom without scrolling sideways", async ({ page }) => {
  // 1280×1024 at 400% is a 320×256 CSS viewport (WCAG 1.4.10).
  await page.setViewportSize({ width: 320, height: 256 });
  await page.goto("/e2e/a11y.html");
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(sideways).toBeLessThanOrEqual(0);
});

const ORDER = [
  "Reset",
  "Start",
  "Sound",
  "− 1 hr",
  "− 1 min",
  "+ 1 min",
  "+ 1 hr",
];

/** The focused control inside the timer, and its outline. */
function focused(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement?.shadowRoot?.activeElement;
    if (!el) return null;
    const style = getComputedStyle(el);
    return {
      name: el.textContent?.trim(),
      outline: `${style.outlineStyle} ${style.outlineWidth}`,
    };
  });
}

test.describe("keyboard", () => {
  test("Tab reaches every control in order, each with a 3px focus ring", async ({
    page,
  }) => {
    await page.goto("/e2e/a11y.html");
    for (const name of ORDER) {
      await page.keyboard.press("Tab");
      expect(await focused(page)).toEqual({ name, outline: "solid 3px" });
    }
  });

  test("Space and Enter work the main button", async ({ page }) => {
    await page.goto("/e2e/a11y.html");
    await page.keyboard.press("Tab"); // Reset
    await page.keyboard.press("Tab"); // Start
    await page.keyboard.press("Space");
    expect(await status(page)).toBe("Running");
    expect((await focused(page))?.name).toBe("Pause");
    await page.keyboard.press("Enter");
    expect(await status(page)).toBe("Paused");
  });
});

for (const width of [1280, 320]) {
  test(`every button is at least 44×44 at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/e2e/a11y.html");
    const small = await timer(page).evaluate((el) =>
      [...(el.shadowRoot?.querySelectorAll("button") ?? [])]
        .filter((b) => !b.hidden)
        .map((b) => ({
          name: b.textContent?.trim(),
          box: b.getBoundingClientRect(),
        }))
        .filter(({ box }) => box.width < 44 || box.height < 44)
        .map(({ name }) => name),
    );
    expect(small).toEqual([]);
  });
}

test("catches up after a sleeping tab, and still finishes", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/e2e/a11y.html"); // 65s
  await timer(page).getByRole("button", { name: "Start" }).click();

  // Like a hidden tab: 30s pass, and the waiting timeout fires once, late.
  await page.clock.fastForward(30_000);
  await expect(timer(page).getByRole("timer")).toHaveText(
    /35 seconds remaining/,
  );

  await page.clock.fastForward(60_000);
  expect(await status(page)).toBe("Time's up");
  const announced = await timer(page).evaluate(
    (el) => el.shadowRoot?.querySelector('[role="status"]')?.textContent,
  );
  expect(announced).toBe("Time's up, after 1 minute, 5 seconds.");
});

// Proves the axe checks above can fail: if axe couldn't see inside the
// shadow DOM, this would pass silently and so would every check above.
// It uses the status text: axe skips aria-hidden text, so the digits and
// caption aren't checked by axe at all. themes.spec.ts covers those.
test("axe does see inside the timer (canary)", async ({ page }) => {
  await page.goto("/e2e/a11y.html");
  await page.addStyleTag({
    content: "cycle-timer { --cycle-timer-ink: #1a1a1a; }",
  });
  expect((await axe(page)).join("\n")).toContain("color-contrast");
});
