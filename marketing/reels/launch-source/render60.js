// node render4k.js <html> <outDir> <scale> <from> <to> [times]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const FPS = Number(process.env.FPS || 30);
(async () => {
  const [, , html, out, scale, from, to, only] = process.argv; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--disable-gpu-vsync'] }); const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: Number(scale) });
  await p.goto('file://' + path.resolve(html)); await p.evaluate(() => window.ready);
  const list = only ? only.split(',').map((x) => Math.round(Number(x) * FPS)) : Array.from({ length: Number(to) - Number(from) }, (_, i) => Number(from) + i);
  for (const i of list) { await p.evaluate((t) => render(t), i / FPS); await p.screenshot({ path: `${out}/f${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 }); }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
