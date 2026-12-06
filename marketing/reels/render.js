// Renders an HTML reel to PNG frames: node render.js <reel.html> <framesDir>
// The page sets window.DURATION and exposes window.render(t).
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const file = path.resolve(process.argv[2]); const out = path.resolve(process.argv[3]); const FPS = 30;
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p.goto('file://' + file); await p.evaluate(() => document.fonts.ready);
  const only = process.argv[4] ? process.argv[4].split(',').map(Number) : null;
  const n = Math.round(FPS * await p.evaluate(() => window.DURATION || 7.5));
  for (let i = 0; i < n; i++) {
    const t = i / FPS; if (only && !only.some((x) => Math.abs(x - t) < 1e-6)) continue;
    await p.evaluate((t) => render(t), t);
    await p.screenshot({ path: `${out}/f${String(i).padStart(4, '0')}.png` });
  }
  await b.close();
})();
