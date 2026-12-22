// Convert remaining internal <a href="/..."> to next/link <Link>, including
// multi-line anchors, so the /vibe basePath is applied.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('apps/web');
const files = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== '.next') walk(p); }
    else if (p.endsWith('.tsx')) files.push(p);
  }
};
walk(path.join(root, 'app'));
walk(path.join(root, 'components'));

let changed = 0;
for (const f of files) {
  let src = fs.readFileSync(f, 'utf8');
  let out = src;
  let count = 0;
  // find each <a ...> that is internal
  const re = /<a(\s+)href=(?:"(?!https?:)[^"]*"|\{`(?!https?:)[^`]*`\}|\{(?!`)[^}]*\})/g;
  let m;
  let offset = 0;
  while ((m = re.exec(src))) {
    const start = m.index;
    // find the closing tag after this open tag
    const closeIdx = src.indexOf('</a>', start);
    if (closeIdx === -1) continue;
    // replace in out the region between start and closeIdx
    const before = out.slice(0, start) + '<Link' + m[1] + 'href=' + m[0].slice(m[0].indexOf('href=') + 5);
    // simpler: rebuild out via replacements with absolute offsets (out offsets shift), so rebuild at end
    count++;
  }
  if (!count) continue;
  // Do sequential string replacement on out using markers: opening then first following </a>
  let idx = 0;
  while (true) {
    const openIdx = out.indexOf('<a href=', idx);
    if (openIdx === -1) break;
    const closeIdx = out.indexOf('</a>', openIdx);
    if (closeIdx === -1) break;
    out = out.slice(0, openIdx) + '<Link href=' + out.slice(openIdx + '<a href='.length, closeIdx) + '</Link>' + out.slice(closeIdx + 4);
    idx = closeIdx + 4;
  }
  if (out !== src) {
    if (!/import\s+Link\s+from\s+["']next\/link["']/.test(out)) {
      out = out.replace(/^(import .*;\n)/m, `$1import Link from "next/link";\n`);
    }
    fs.writeFileSync(f, out);
    changed++;
    console.log('fixed', path.relative(root, f));
  }
}
console.log('files changed:', changed);
