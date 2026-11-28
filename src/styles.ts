// The element's stylesheet. Sizes inside the dial use container units
// (cqi), so the fit rules hold at any width: each is the canvas size in px
// divided by the 340px dial, e.g. 64px → 18.82cqi.
//
// Pages theme it with --cycle-timer-* custom properties, which pass into
// the shadow DOM. Inside, each maps to a private --_* variable with the
// Cycle default.
import { COLOR_NAMES, CYCLE_COLORS } from "./themes";

const colors = COLOR_NAMES.map(
  (name) => `--_${name}: var(--cycle-timer-${name}, ${CYCLE_COLORS[name]});`,
).join("\n  ");

export const CSS = `
:host {
  ${colors}
  --_font: var(--cycle-timer-font, "Tr2n", system-ui, sans-serif);
  --_ui-font: var(--cycle-timer-ui-font, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);

  display: block;
  max-width: 440px;
  container-type: inline-size;
}

[hidden] { display: none !important; }

.vh {
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
}

.timer {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  padding: 32px 20px;
  border-radius: 16px;
  background: var(--_bg);
  color: var(--_ink);
  font-family: var(--_ui-font);
}

.title {
  margin: 0;
  font: 400 clamp(24px, 7.7cqi, 34px)/1 var(--_font);
  letter-spacing: 0.04em;
  color: var(--_accent);
  text-align: center;
}

/* Rings */
.dial {
  position: relative;
  width: min(340px, 100%);
  aspect-ratio: 1;
  container-type: inline-size;
}
.dial svg { display: block; width: 100%; height: 100%; }
.track { stroke: var(--_track); }
.arc-seconds { stroke: var(--_accent); }
.arc-overall { stroke: var(--_ink); }

/* Readout, centered in the inner ring's 196/340 hole */
.readout {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2.35cqi;
}
.digits {
  display: flex;
  align-items: baseline;
  font-family: var(--_font);
  line-height: 1;
  color: var(--_accent);
}
/* Fixed-width boxes, so the readout doesn't shift as digits change. */
.d { display: inline-block; width: 0.76em; text-align: center; }
.c { display: inline-block; width: 0.22em; text-align: center; }

.big { font-size: 18.82cqi; }
.colon, .secs { font-size: 8.24cqi; }
[data-size="hours"] .big { font-size: 14.12cqi; }
[data-size="hours"] .colon, [data-size="hours"] .secs { font-size: 6.47cqi; }
[data-size="long-hours"] .big { font-size: 11.76cqi; }
[data-size="long-hours"] .colon, [data-size="long-hours"] .secs { font-size: 5.29cqi; }

.caption {
  display: flex;
  font: 600 clamp(11px, 3.82cqi, 13px)/1.2 var(--_ui-font);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--_muted);
}

/* The last-minute collapse: everything but the seconds folds away, and the
   seconds grow to full size. Size changes at the hour boundary animate too. */
.lead {
  display: inline-block;
  overflow: hidden;
  white-space: pre;
  max-width: 65cqi;
  opacity: 1;
}
[data-last-minute] .lead { max-width: 0; opacity: 0; }
[data-last-minute] .secs { font-size: 18.82cqi; }

/* Transitions switch on only after the first frames (data-animate), so
   nothing animates into place on load. Firefox resolves cqi late and would
   otherwise shrink the readout from ~2x size, and the rings would sweep in
   from empty. */
[data-animate] .arc { transition: stroke-dashoffset 0.25s linear; }
[data-animate] .lead {
  transition: max-width 0.45s ease, opacity 0.3s ease, font-size 0.45s ease;
}
[data-animate] .secs { transition: font-size 0.45s ease; }

@media (prefers-reduced-motion: reduce) {
  [data-animate] .arc, [data-animate] .lead, [data-animate] .secs {
    transition: none;
  }
}

.status {
  margin: 0;
  font: 600 15px/1.3 var(--_ui-font);
  text-align: center;
}

/* Buttons. Nothing here wraps: each row has a fixed shape on each side of
   the one 400px breakpoint, so the timer's height depends only on its width
   and a page can reserve the space before the script loads. */
.controls {
  display: flex;
  gap: 12px;
  width: 100%;
}
.controls button { flex: 1 1 0; min-width: 0; padding: 0 12px; }
.controls .primary { flex-grow: 1.4; }
.adjust {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
}
@container (max-width: 400px) {
  .controls { flex-direction: column; }
  .controls button { flex: none; }
  .adjust { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

button {
  box-sizing: border-box;
  min-width: 48px;
  min-height: 48px;
  padding: 0 16px;
  border: 2px solid var(--_line);
  border-radius: 8px;
  background: transparent;
  color: var(--_ink);
  font: 600 16px/1 var(--_ui-font);
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
}
button:hover { border-color: var(--_accent); }
.adjust button { padding: 0 8px; }
.primary {
  border-color: var(--_accent);
  background: var(--_accent);
  color: var(--_on-accent);
}
.primary:hover { border-color: var(--_ink); }
button span { display: inline-flex; }
button[aria-disabled="true"] { opacity: 0.45; cursor: not-allowed; }
button[aria-disabled="true"]:hover { border-color: var(--_line); }
.primary[aria-disabled="true"]:hover { border-color: var(--_accent); }

:focus-visible { outline: 3px solid var(--_focus); outline-offset: 3px; }

/* Windows High Contrast and other forced-color modes: the browser replaces
   page colors with the user's, so name system colors explicitly where ours
   would be lost. */
@media (forced-colors: active) {
  .dial svg { forced-color-adjust: none; }
  /* A thin outline, not a band: the user's palette may make the track and
     the arc equally dark, so thickness tells them apart. */
  .track { stroke: CanvasText; stroke-width: 2px; }
  .arc-seconds { stroke: Highlight; }
  .arc-overall { stroke: CanvasText; }
  button, .primary { border-color: ButtonText; }
  button[aria-disabled="true"] {
    opacity: 1;
    color: GrayText;
    border-color: GrayText;
  }
  :focus-visible { outline-color: Highlight; }
}
`;
