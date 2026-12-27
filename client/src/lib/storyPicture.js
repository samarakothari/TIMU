import { SITE_NAME } from './site';

const W = 1080;
const H = 1920;
const DISPLAY = '"Space Grotesk", Inter, system-ui, sans-serif';
const TEXT = 'Inter, system-ui, sans-serif';

/** Break text into lines that fit, splitting any single word that is wider than the card. */
function wrap(ctx, text, width) {
  const lines = [];
  for (const para of text.split(/\n+/)) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) {
        if (line && ctx.measureText(line + ch).width > width) { lines.push(line); line = ''; }
        line += ch;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * A story-sized picture of a TIMU or an advice answer. It never includes who
 * posted it, so nobody's name ends up outside the app.
 * `blocks` is a list of { text, size, weight, color, display, gap }.
 */
async function draw({ label, blocks, footer }) {
  try {
    await Promise.all([document.fonts.load(`700 60px "Space Grotesk"`), document.fonts.load('500 44px Inter'), document.fonts.load('700 44px Inter')]);
  } catch { /* system fonts are fine */ }
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#fb7185');
  bg.addColorStop(0.48, '#e64bd7');
  bg.addColorStop(1, '#6366f1');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const pad = 72;
  const inner = W - 2 * 80 - 2 * pad;
  const maxCard = 1180;
  const layOut = (scale) => blocks.filter((b) => b.text).map((b) => {
    const size = Math.round(b.size * scale);
    const font = `${b.weight} ${size}px ${b.display ? DISPLAY : TEXT}`;
    ctx.font = font;
    return { ...b, font, lines: wrap(ctx, b.text, inner), lead: Math.round(size * 1.34) };
  });
  const measure = (list) => list.reduce((h, b) => h + b.lines.length * b.lead + (b.gap || 0), 2 * pad + 70);
  // Shrink the words until the whole story fits; a very long one is cut with "…".
  let scale = 1;
  let laid = layOut(scale);
  while (measure(laid) > maxCard && scale > 0.62) { scale -= 0.06; laid = layOut(scale); }
  let height = measure(laid);
  while (height > maxCard) {
    const last = laid[laid.length - 1];
    if (last.lines.length < 2) break;
    last.lines.pop();
    last.lines[last.lines.length - 1] = `${last.lines[last.lines.length - 1].replace(/[\s.,…]+$/, '').slice(0, -1)}…`;
    height -= last.lead;
  }

  const top = Math.round((H - height) / 2);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `700 150px ${DISPLAY}`;
  ctx.fillText('TIMU', W / 2, top - 96);
  ctx.font = `600 38px ${TEXT}`;
  ctx.fillText('Today I Messed Up', W / 2, top - 36);

  ctx.save();
  ctx.shadowColor = 'rgba(27,19,32,.28)';
  ctx.shadowBlur = 70;
  ctx.shadowOffsetY = 26;
  ctx.fillStyle = '#fff';
  roundRect(ctx, 80, top, W - 160, height, 56);
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  let y = top + pad;
  ctx.fillStyle = '#c026d3';
  ctx.font = `700 34px ${TEXT}`;
  ctx.fillText(label, 80 + pad, y + 30);
  y += 70;
  for (const b of laid) {
    y += b.gap || 0;
    ctx.font = b.font;
    ctx.fillStyle = b.color;
    for (const line of b.lines) { y += b.lead; ctx.fillText(line, 80 + pad, y - b.lead * 0.26); }
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `700 46px ${DISPLAY}`;
  ctx.fillText(footer, W / 2, top + height + 100);
  ctx.font = `600 36px ${TEXT}`;
  ctx.fillText(SITE_NAME, W / 2, top + height + 158);
  return new Promise((resolve, reject) => { canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Couldn’t make the picture.'))), 'image/png'); });
}

const INK = '#1b1320';
export const postPicture = (p) => draw({
  label: p.category ? `${p.category.emoji} ${p.category.name}` : '🤦 Today I Messed Up',
  blocks: [{ text: p.title, size: 62, weight: 700, color: INK, display: true }, { text: p.body, size: p.body.length < 160 ? 56 : 46, weight: 500, color: '#3a3040', gap: 18 }],
  footer: 'What did you mess up today?',
});
export const takePicture = (d) => draw({
  label: '🌶️ Hot take of the day',
  blocks: [{ text: d.text, size: 76, weight: 700, color: INK, display: true, gap: 10 }],
  footer: 'Agree, or nope?',
});
export const answerPicture = (a) => draw({
  label: `${a.emoji} ${a.persona} says`,
  blocks: [
    { text: a.question ? `“${a.question.title || a.question.body.slice(0, 120)}”` : '', size: 36, weight: 500, color: '#7d7186' },
    { text: a.title, size: 64, weight: 700, color: INK, display: true, gap: 26 },
    { text: a.opener, size: 46, weight: 700, color: '#3a3040', gap: 20 },
    { text: a.advice, size: 46, weight: 500, color: '#3a3040', gap: 20 },
  ],
  footer: 'Funny advice that works. Mostly.',
});
