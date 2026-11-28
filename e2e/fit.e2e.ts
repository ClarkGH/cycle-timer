import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const CASES = ["minutes", "hours", "long-hours", "last-minute"] as const;
// The overall ring's inner edge in the 340-unit viewBox (r 104 − 6).
const HOLE = 98 / 340;

async function useTr2n(page: Page): Promise<void> {
  await page.addStyleTag({
    content: `@font-face { font-family: "Tr2n"; src: url("/legacy/public/fonts/tr2n/Tr2n.ttf"); }`,
  });
  await page.evaluate(async () => {
    await document.fonts.load('64px "Tr2n"');
  });
}

/** How far each readout box's corners reach, as a share of the hole. */
async function reach(page: Page, name: string) {
  return page
    .locator(`cycle-timer[data-case="${name}"]`)
    .evaluate((el, hole) => {
      const root = el.shadowRoot;
      const svg = root?.querySelector("svg")?.getBoundingClientRect();
      if (!root || !svg) throw new Error("not rendered");
      const cx = svg.left + svg.width / 2;
      const cy = svg.top + svg.height / 2;
      const radius = svg.width * hole;
      const worst = (selector: string) => {
        const box = root.querySelector(selector)?.getBoundingClientRect();
        if (!box) throw new Error(`no ${selector}`);
        const corners = [
          [box.left, box.top],
          [box.right, box.top],
          [box.left, box.bottom],
          [box.right, box.bottom],
        ];
        return Math.max(
          ...corners.map(([x, y]) => Math.hypot(x - cx, y - cy) / radius),
        );
      };
      return { digits: worst(".digits"), caption: worst(".caption") };
    }, HOLE);
}

for (const font of ["TR2N", "fallback font"] as const) {
  for (const width of [1280, 320]) {
    test.describe(`${font} at ${width}px`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/e2e/fit.html");
        if (font === "TR2N") await useTr2n(page);
      });

      for (const name of CASES) {
        test(`the ${name} readout stays inside the ring`, async ({ page }) => {
          const { digits, caption } = await reach(page, name);
          expect(digits).toBeLessThan(1);
          expect(caption).toBeLessThan(1);
        });
      }

      test("nothing animates into place on load", async ({ page }) => {
        const running = await page
          .locator("cycle-timer")
          .evaluateAll((timers) =>
            timers.flatMap((el) =>
              (el.shadowRoot?.getAnimations() ?? []).map((a) =>
                a instanceof CSSTransition ? a.transitionProperty : "other",
              ),
            ),
          );
        expect(running).toEqual([]);
      });

      test("nothing overflows the page or its box", async ({ page }) => {
        const pageOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(pageOverflow).toBeLessThanOrEqual(0);

        const clipped = await page
          .locator("cycle-timer")
          .evaluateAll((timers) =>
            timers.flatMap((el) =>
              [...(el.shadowRoot?.querySelectorAll("button, .title") ?? [])]
                .filter((node) => node.scrollWidth > node.clientWidth)
                .map((node) => node.textContent?.trim()),
            ),
          );
        expect(clipped).toEqual([]);
      });
    });
  }
}
