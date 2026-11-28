import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const timer = (page: Page) => page.locator('cycle-timer[data-case="minutes"]');

/** Computed style of an element inside the timer's shadow DOM. */
function styleOf(page: Page, selector: string, property: string) {
  return timer(page).evaluate(
    (el, [sel, prop]) => {
      const node = el.shadowRoot?.querySelector(sel);
      if (!node) throw new Error(`no ${sel}`);
      return getComputedStyle(node).getPropertyValue(prop);
    },
    [selector, property] as const,
  );
}

test.beforeEach(async ({ page }) => {
  await page.goto("/e2e/fit.html");
});

test("uses the Cycle colors by default", async ({ page }) => {
  expect(await styleOf(page, ".title", "color")).toBe("rgb(111, 195, 223)");
  expect(await styleOf(page, ".timer", "background-color")).toBe(
    "rgb(0, 0, 0)",
  );
});

test("takes --cycle-timer-* properties from the page", async ({ page }) => {
  await page.addStyleTag({
    content: `cycle-timer {
      --cycle-timer-accent: #b3335d;
      --cycle-timer-bg: #ecebf2;
      --cycle-timer-font: Georgia, serif;
    }`,
  });
  expect(await styleOf(page, ".title", "color")).toBe("rgb(179, 51, 93)");
  expect(await styleOf(page, ".timer", "background-color")).toBe(
    "rgb(236, 235, 242)",
  );
  expect(await styleOf(page, ".title", "font-family")).toContain("Georgia");
});

test.describe("forced colors", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    "Only Chromium can emulate forced colors",
  );

  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
  });

  // Chromium turns the background to the user's Canvas color but leaves
  // SVG strokes alone, so without our rules the inner ring was #e6ffff on
  // white (about 1.1:1).
  test("keeps both rings at 3:1 or more against the background", async ({
    page,
  }) => {
    const canvas = await styleOf(page, ".timer", "background-color");
    for (const ring of [".arc-seconds", ".arc-overall"]) {
      const stroke = await styleOf(page, ring, "stroke");
      expect(contrast(stroke, canvas), ring).toBeGreaterThanOrEqual(3);
    }
  });

  test("draws the track thinner than the arcs, so they can't blend", async ({
    page,
  }) => {
    const width = async (selector: string) =>
      parseFloat(await styleOf(page, selector, "stroke-width"));
    const track = await width(".track");
    expect(track).toBeLessThan((await width(".arc-seconds")) / 4);
    expect(track).toBeLessThan((await width(".arc-overall")) / 4);
  });

  test("keeps button borders at 3:1 or more", async ({ page }) => {
    const canvas = await styleOf(page, ".timer", "background-color");
    const border = await styleOf(page, "button", "border-top-color");
    expect(contrast(border, canvas)).toBeGreaterThanOrEqual(3);
  });
});

/** "rgb(r, g, b)" or "rgba(r, g, b, a)", with alpha blended onto `under`. */
function rgb(color: string, under: number[] = [255, 255, 255]): number[] {
  const parts = /rgba?\(([^)]+)\)/.exec(color)?.[1].split(",").map(Number);
  if (!parts || parts.length < 3) throw new Error(`can't read ${color}`);
  const alpha = parts[3] ?? 1;
  return parts.slice(0, 3).map((c, i) => c * alpha + under[i] * (1 - alpha));
}

function contrast(fg: string, bg: string): number {
  const back = rgb(bg);
  const lum = (channels: number[]) => {
    const [r, g, b] = channels.map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [lum(rgb(fg, back)), lum(back)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}
