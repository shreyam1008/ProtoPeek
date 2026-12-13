import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

// Release builds embed this tree instead of dist. Keep the checked-in Vite output
// readable by plain go builds, the bundle budget checker and code review tools.
const root = fileURLToPath(new URL('../internal/resources/app/', import.meta.url));
const input = join(root, 'dist');
const output = join(root, '.packed');
const files = readdirSync(input, { recursive: true, withFileTypes: true });
rmSync(output, { recursive: true, force: true });
for (const file of files) {
  if (file.isDirectory()) continue;
  if (!file.isFile()) throw new Error(`Unsupported console asset: ${file.name}`);
  const source = join(file.parentPath, file.name);
  const target = join(output, relative(input, source));
  const bytes = readFileSync(source);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, /\.(js|css)$/.test(file.name) ? gzipSync(bytes, { level: 9 }) : bytes);
}
