import { describe, expect, it } from "vitest";
import type { ThemeColors } from "./themes";
import { CYCLE_COLORS, PORTFOLIO_THEMES } from "./themes";

/** WCAG 2.2 relative luminance of a #rrggbb color. */
function luminance(hex: string): number {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) throw new Error(`not a #rrggbb color: ${hex}`);
  const [r, g, b] = match.slice(1).map((part) => {
    const c = parseInt(part, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("contrast()", () => {
  it("matches known values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
});

// [foreground, background, minimum, what it is]
const PAIRS: [keyof ThemeColors, keyof ThemeColors, number, string][] = [
  ["ink", "bg", 4.5, "status text and button labels (1.4.3)"],
  ["accent", "bg", 4.5, "the title and digits (1.4.3)"],
  ["muted", "bg", 4.5, "the unit caption, 11-13px (1.4.3)"],
  ["on-accent", "accent", 4.5, "the main button's label (1.4.3)"],
  ["line", "bg", 3, "button borders (1.4.11)"],
  ["focus", "bg", 3, "the focus ring (1.4.11)"],
];

const THEMES: [string, ThemeColors][] = [
  ["Cycle (default)", CYCLE_COLORS],
  ["portfolio dark", PORTFOLIO_THEMES.dark],
  ["portfolio light", PORTFOLIO_THEMES.light],
];

describe.each(THEMES)("%s theme", (_name, theme) => {
  it.each(PAIRS)("%s on %s is at least %d:1 for %s", (fg, bg, min) => {
    expect(contrast(theme[fg], theme[bg])).toBeGreaterThanOrEqual(min);
  });
});
