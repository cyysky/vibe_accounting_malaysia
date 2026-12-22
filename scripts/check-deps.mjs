// Check declared dependencies for deprecation and maintenance status.
// Usage: node scripts/check-deps.mjs
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const files = [
  "package.json",
  "apps/web/package.json",
  "apps/api/package.json",
  "packages/shared/package.json",
];

const seen = new Map();
for (const f of files) {
  const pkg = JSON.parse(readFileSync(f, "utf8"));
  for (const field of ["dependencies", "devDependencies"]) {
    for (const [name, range] of Object.entries(pkg[field] ?? {})) {
      if (!seen.has(name)) seen.set(name, { range, where: [] });
      seen.get(name).where.push(f);
    }
  }
}

const rows = [];
for (const [name, info] of seen) {
  let meta;
  try {
    const out = execSync(`npm view ${name} deprecated time.modified version --json`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    meta = JSON.parse(out || "{}");
  } catch {
    rows.push({ name, range: info.range, status: "lookup-failed" });
    continue;
  }
  const single = typeof meta === "object" && meta !== null && !Array.isArray(meta) ? meta : {};
  const dep = single.deprecated || "";
  rows.push({
    name,
    range: info.range,
    latest: single.version,
    deprecated: dep ? String(dep).slice(0, 120) : "",
    modified: single["time.modified"],
  });
}

const deprecated = rows.filter((r) => r.deprecated);
console.log(`direct deps: ${rows.length}, deprecated: ${deprecated.length}`);
for (const r of deprecated) console.log(`- ${r.name} ${r.range} -> ${r.deprecated}`);

// Stale = no publish in the last 3 years. Print for a manual retire/replace decision.
const now = Date.now();
const stale = rows.filter((r) => r.modified && now - new Date(r.modified).getTime() > 3 * 365 * 24 * 3600 * 1000);
console.log(`\nnot published in 3+ years: ${stale.length}`);
for (const r of stale) console.log(`- ${r.name} ${r.range} last=${String(r.modified).slice(0, 10)}`);

const behind = rows.filter((r) => r.latest && r.latest !== r.range.replace(/^[^0-9]*/, "").split(".")[0] + "." + (r.range.match(/\d+\.(\d+)/) || [])[1]);
console.log("\nlatest versions:");
for (const r of rows) console.log(`  ${r.name.padEnd(32)} ${String(r.range).padEnd(12)} latest=${r.latest}`);
