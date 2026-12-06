const { chromium } = require('playwright');
(async () => {
  const dir = process.argv[2]; const FPS = 30, DUR = 7.5;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p.goto('file://' + dir + '/reel.html'); await p.evaluate(() => document.fonts.ready);
  const only = process.argv[3] ? process.argv[3].split(',').map(Number) : null;
  const n = Math.round(FPS * DUR);
  for (let i = 0; i < n; i++) {
    const t = i / FPS; if (only && !only.includes(t)) continue;
    await p.evaluate((t) => render(t), t);
    await p.screenshot({ path: `${dir}/frames/f${String(i).padStart(4, '0')}.png` });
  }
  await b.close();
})();
