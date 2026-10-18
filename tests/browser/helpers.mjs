import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const GAME_URL = pathToFileURL(path.join(root, 'index.html')).href;
export const DESKTOP = { width: 1280, height: 800 };
export const MOBILE = { width: 390, height: 780 };

// SPIKE: spike-audio/brisk.js is gitignored/optional. Tolerate ONLY its load failure (that exact resource), nothing broader.
export function isOptionalSpikeAudioMiss(m) {
  return m.type() === 'error' && /^Failed to load resource/.test(m.text()) && /\/spike-audio\/brisk\.js$/.test(m.location().url || '');
}

export async function launchGame(viewport = DESKTOP, { beforeGoto } = {}) {
  // --disable-audio-output: Chromium uses a fake output stream, so the AudioContext clock advances
  // even when the host audio device is busy/stuck (observed: ctx.currentTime frozen while 'running').
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output'] });
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !isOptionalSpikeAudioMiss(m)) errors.push('console.error: ' + m.text()); });
  // index.html wraps its script in an IIFE, so state/tracks/slap/... are not reachable from
  // page.evaluate. Serve a copy with the wrapper removed (top-level const/let become reachable
  // by bare name). index.html on disk is untouched; no-ops if the wrapper is ever removed.
  await page.route(GAME_URL, (route) => {
    let html = fs.readFileSync(fileURLToPath(GAME_URL), 'utf8');
    html = html.replace("<script>\n(() => {\n'use strict';", "<script>\n'use strict';");
    html = html.replace('\n})();\n</script>', '\n</script>');
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
  });
  if (beforeGoto) await beforeGoto(page);
  await page.goto(GAME_URL);
  return { page, errors, close: () => browser.close() };
}
