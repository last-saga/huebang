// Pre-sync check for the Huebang web build in www/.
// - fails if www/index.html is missing or is still the placeholder
// - warns about http(s):// references (external requests break offline play,
//   hurt App Store guideline 4.2, and are blocked on Poki)
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const indexPath = join(root, "www", "index.html");

if (!existsSync(indexPath)) {
  console.error("✖ www/index.html not found. Copy the Huebang game build into www/ first.");
  process.exit(1);
}

const html = readFileSync(indexPath, "utf8");

if (html.includes("HUEBANG_PLACEHOLDER")) {
  console.error("✖ www/index.html is still the placeholder. Replace it with the real game file.");
  process.exit(1);
}

const urls = [...html.matchAll(/https?:\/\/[^\s"'`<>)]+/g)].map((m) => m[0]);
const unique = [...new Set(urls)];
if (unique.length) {
  console.warn(`⚠ ${unique.length} external URL(s) found in www/index.html. Make sure none are loaded at runtime (fonts, scripts, images, audio):`);
  for (const u of unique.slice(0, 30)) console.warn("   " + u);
} else {
  console.log("✓ No external URLs found.");
}

if (!/user-scalable\s*=\s*no|maximum-scale\s*=\s*1/.test(html)) {
  console.warn("⚠ viewport meta does not disable zoom (add user-scalable=no) — pinch-zoom makes the app feel like a web page.");
}

const swv = /VERSION = 'huebang-([\d.]+)'/.exec(readFileSync(join(root, "www", "sw.js"), "utf8"))?.[1];
const vs = [...new Set([...html.matchAll(/\.js\?v=([\d.]+)/g)].map((m) => m[1]))];
if (vs.length !== 1 || vs[0] !== swv) {
  console.error(`✖ version mismatch: sw.js ${swv}, index.html ${vs.join(", ")}`);
  process.exit(1);
}

console.log("✓ www/index.html ready (" + (html.length / 1024).toFixed(1) + " KB).");
