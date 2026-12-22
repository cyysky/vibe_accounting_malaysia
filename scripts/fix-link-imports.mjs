// Ensure files using <Link> import it from next/link.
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

let n = 0;
for (const f of files) {
  let src = fs.readFileSync(f, 'utf8');
  if (!/<Link[\s>]/.test(src)) continue;
  if (/import\s+Link\s+from\s+["']next\/link["']/.test(src)) continue;
  if (/^['"]use client['"];?\s*\n/.test(src)) {
    src = src.replace(/^(['"]use client['"];?\s*\n)/, `$1\nimport Link from "next/link";\n`);
  } else {
    src = src.replace(/^(import .*;\n)/m, `$1import Link from "next/link";\n`);
  }
  fs.writeFileSync(f, src);
  n++;
  console.log('import added', path.relative(root, f));
}
console.log('files:', n);
