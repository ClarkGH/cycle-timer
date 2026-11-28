# Cycle Timer

A countdown timer web component, `<cycle-timer>`, rebuilt from Tron Timer (2015). Its only user is Clark's portfolio, which copies in the built file. No npm package.

## Where things live

- `src/` - the component. Specs sit next to the code as `*.spec.ts`.
- `legacy/` - the 2015 app, kept as it was for the before/after. Don't edit it; lint and Prettier skip it.
- `.claude/spikes/` (local) - the current plan and decisions. Read it before working here.
- [README.md](README.md) - Clark's words. Never "fix" its wording; propose edits and ask.

## Hard rules

Breaking one knowingly is Clark's call, never yours. Flag it instead.

- **pnpm only.** One-off tools run with `pnpm dlx`, never `npx`.
- **WCAG 2.2 AA** for every UI change: contrast, visible focus, names on controls, nothing that relies on color or motion alone. Respect reduced motion and forced colors.
- **No runtime dependencies.** A plain custom element, no framework.
- **It has to work under the portfolio's CSP:** no inline scripts, no `style=""` in markup, no network requests.
- American spelling.

## Commands

- `pnpm test` - Vitest
- `pnpm typecheck` - `tsc --noEmit`
- `pnpm lint` - ESLint 10 flat config ([eslint.config.js](eslint.config.js)), type-checked rules on `.ts`
- `pnpm format` / `pnpm format:check` - Prettier, default style

## What "done" means

Tests green, typecheck clean, lint with no errors, `format:check` clean. Don't weaken, skip, or delete a check to get green; if it's red and out of scope, stop and say why.

## How we work

- One moving part per slice. Checks green before the next slice starts.
- After a slice, ask Clark 2-3 "what would go wrong if" questions instead of supplying the why.
- Small diffs. No drive-by refactors, no speculative abstraction.
- Clark commits. Don't commit, and don't ask to.
