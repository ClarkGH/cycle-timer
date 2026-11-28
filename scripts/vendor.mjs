// Copies the built timer into the portfolio and records where it came from.
//   pnpm build && pnpm vendor ../portfolio
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const FILES = [
  "cycle-timer.js",
  "tr2n-subset.woff2",
  "TR2N-License.txt",
  "TR2N-Readme.txt",
];

const portfolio = process.argv[2];
if (!portfolio || !existsSync(join(portfolio, "astro.config.mjs"))) {
  console.error("Usage: pnpm vendor <path to the portfolio repo>");
  process.exit(1);
}
for (const file of FILES) {
  if (!existsSync(join("dist", file))) {
    console.error(`dist/${file} is missing: run pnpm build first.`);
    process.exit(1);
  }
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const commit = git("rev-parse", "HEAD");
const dirty = git("status", "--porcelain") !== "";

const target = join(portfolio, "src/vendor/cycle-timer");
mkdirSync(target, { recursive: true });
for (const file of FILES) copyFileSync(join("dist", file), join(target, file));

writeFileSync(
  join(target, "SOURCE.md"),
  `# Cycle Timer, vendored

Built by \`pnpm build\` in the cycle-timer repo and copied here by \`pnpm vendor\`. Don't edit these files: change the timer there, rebuild and copy again.

- Source: https://github.com/ClarkGH/cycle-timer
- Commit: \`${commit}\`${dirty ? " **plus uncommitted changes** (rebuild from a clean commit before deploying)" : ""}
- Copied: ${new Date().toISOString().slice(0, 10)}

The font is TR2N by Jeff Bell, under the SIL Open Font License; its license and readme are kept next to it, as the license requires. It's trimmed to the characters the timer draws.
`,
);
console.log(
  `Copied ${FILES.length} files to ${target}${dirty ? " (from a dirty tree)" : ""}.`,
);
