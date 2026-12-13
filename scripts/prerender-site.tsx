import fs from 'node:fs/promises';
import path from 'node:path';

import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';

import { App } from '../web/src/site/App';

const outputPath = path.resolve(import.meta.dir, '..', 'docs', 'index.html');
const emptyRoot = '<div id="root"></div>';
const html = (await fs.readFile(outputPath, 'utf8')).replace(/\r\n?/g, '\n');
const rootCount = html.split(emptyRoot).length - 1;

if (rootCount !== 1) {
  throw new Error(`Expected one empty ProtoPeek site root, found ${rootCount}.`);
}

const app = renderToString(
  <StrictMode>
    <App />
  </StrictMode>
);

const prerendered = html
  // Vite emits the entry tag. Keep native module timing so Rocket Loader
  // cannot defer the guide search and installer handlers past page load.
  .replaceAll('<script type="module"', '<script data-cfasync="false" type="module"')
  .replace(emptyRoot, `<div id="root">${app}</div>`)
  .replace(/\n(?:[ \t]*\n)+(?=[ \t]*<\/body>)/, '\n');

await fs.writeFile(outputPath, prerendered);
