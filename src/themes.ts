/** The colors a page can set, as --cycle-timer-<name> custom properties. */
export const COLOR_NAMES = [
  "bg",
  "ink",
  "accent",
  "on-accent",
  "muted",
  "track",
  "line",
  "focus",
] as const;
export type ColorName = (typeof COLOR_NAMES)[number];
export type ThemeColors = Readonly<Record<ColorName, string>>;

/** The defaults: the 2015 Tron Timer colors. */
export const CYCLE_COLORS: ThemeColors = {
  bg: "#000000",
  ink: "#e6ffff",
  accent: "#6fc3df",
  "on-accent": "#000000",
  muted: "#8fa9b8",
  track: "#0c141f",
  line: "#4f7d8c",
  focus: "#e6ffff",
};

/**
 * The values the portfolio will set, from its global.css tokens
 * (2026-11-28). The element never imports these, so they stay out of the
 * build; the dev page and the contrast spec use them.
 */
export const PORTFOLIO_THEMES = {
  dark: {
    bg: "#1c1a33",
    ink: "#ece7dd",
    accent: "#e58fa7",
    "on-accent": "#1c1a33",
    muted: "#a8a3bc",
    track: "#36325a",
    line: "#a8a3bc", // the portfolio maps line to its --muted token
    focus: "#e58fa7",
  },
  light: {
    bg: "#ecebf2",
    ink: "#1f1c36",
    accent: "#b3335d",
    "on-accent": "#ecebf2",
    muted: "#57536c",
    track: "#cfcbdc",
    line: "#57536c", // --muted
    focus: "#b3335d",
  },
} as const satisfies Record<string, ThemeColors>;
