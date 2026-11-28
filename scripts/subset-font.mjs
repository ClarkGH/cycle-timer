// Trims TR2N to the characters the timer draws in it, as WOFF2, and copies
// the font's license and readme next to it (the SIL OFL requires them).
// Run by `pnpm build`, after Vite.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import subsetFont from "subset-font";

const FONT_DIR = "legacy/public/fonts/tr2n";
// TR2N is only used for the title and the digits. Change this if either
// changes, or those characters fall back to the system font.
const TEXT = "0123456789:Cycle Timer";

mkdirSync("dist", { recursive: true });
const subset = await subsetFont(readFileSync(`${FONT_DIR}/Tr2n.ttf`), TEXT, {
  targetFormat: "woff2",
});
writeFileSync("dist/tr2n-subset.woff2", subset);
copyFileSync(`${FONT_DIR}/License.txt`, "dist/TR2N-License.txt");
copyFileSync(`${FONT_DIR}/Readme.txt`, "dist/TR2N-Readme.txt");
console.log(`dist/tr2n-subset.woff2: ${subset.length} bytes`);
