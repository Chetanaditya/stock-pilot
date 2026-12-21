/**
 * Assemble the served agentified bundle into dist/ (copy-only tooling).
 *
 * 1. Copies the authored agent-src public files (manifest, links, network
 *    source) into dist/ next to the Vite build output.
 * 2. Copies the Node contract tests into dist/tests/.
 *
 * The runtime reaches dist/runtime via Vite's public/ copy (public/runtime
 * was copied unchanged from the skill). Generated files written later by
 * build_network.mjs (network JSON, discovery files, bridge/) are never
 * touched here.
 *
 * Usage (from techsource_agentified/):  node scripts/assemble.mjs
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const agentSrc = join(root, "agent-src");

if (!existsSync(join(dist, "index.html"))) {
  throw new Error("dist/index.html not found — run `npm run build` first.");
}

for (const file of ["agent-manifest.json", "links.json", "techsource_assistant.hocon"]) {
  cpSync(join(agentSrc, file), join(dist, file));
  console.log(`copied agent-src/${file} -> dist/${file}`);
}

cpSync(join(root, "tests"), join(dist, "tests"), { recursive: true });
console.log("copied tests/ -> dist/tests/");

if (!existsSync(join(dist, "runtime", "index.js"))) {
  throw new Error("dist/runtime/index.js missing — public/runtime was not copied by Vite.");
}
if (!existsSync(join(dist, "site-actions.js")) || !existsSync(join(dist, "bridge", "bridge-actions.js"))) {
  throw new Error("Built agent entries missing — check the multi-entry Vite config.");
}
mkdirSync(join(dist, "bridge"), { recursive: true });
console.log("assemble OK: dist is ready for build_network.mjs");
