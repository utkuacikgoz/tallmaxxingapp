// Composes App Store screenshots (1320 x 2868, 6.9-inch iPhone) from raw captures.
// Usage: node scripts/store/compose.js <rawDir> <outDir>
// Raw captures come from the real app (see docs/SCREENSHOTS.md). Captions live in frames below.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');
const path = require('path');

const [rawDir = 'artifacts/store/raw', outDir = 'artifacts/store/final'] = process.argv.slice(2);
const fonts = path.resolve(__dirname, '../../apps/web/public/fonts');

// Order matters: the first three frames are what a searcher sees in results.
const frames = [
  { raw: 'result', theme: 'dark', title: 'How tall will\nyour child be?', body: 'An adult height estimate\nwith an honest range', callout: { x: 40, y: 296, w: 1240, h: 640 } },
  { raw: 'growth', theme: 'light', pro: true, title: 'A growth chart\nthat keeps up', body: 'CDC and WHO percentiles,\nupdated with every check-in' },
  { raw: 'method', theme: 'light', title: 'The math is\nnever hidden', body: 'Khamis–Roche and mid-parental\nheight, with published sources' },
  { raw: 'parents', theme: 'dark', title: 'A few questions,\none clear answer', body: 'Age, height and both\nparents’ heights' },
  { raw: 'today', theme: 'light', pro: true, title: 'Small habits,\nreal streaks', body: 'Sleep, food and movement\nmatched to their age' },
  { raw: 'plan', theme: 'light', pro: true, title: 'A plan for\ntheir age', body: 'Bedtime, groceries and activity,\nweek by week' },
];

const W = 1320;
const H = 2868;
const PHONE_W = 1060;
const BEZEL = 24;
const SCREEN_W = PHONE_W - BEZEL * 2;
const scale = SCREEN_W / 1320;
const STATUS_H = Math.round(54 * 3 * scale);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');

function page(frame, img) {
  const dark = frame.theme === 'dark';
  const callout = frame.callout
    ? `<div class="callout" style="width:${frame.callout.w * scale * 1.08}px;height:${frame.callout.h * scale * 1.08}px;left:${(W - frame.callout.w * scale * 1.08) / 2}px;top:${PHONE_TOP + BEZEL + STATUS_H + frame.callout.y * scale - 30}px">
         <div style="width:100%;height:100%;background-image:url('${img}');background-size:${1320 * scale * 1.08}px auto;background-position:-${frame.callout.x * scale * 1.08}px -${frame.callout.y * scale * 1.08}px"></div>
       </div>`
    : '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:IT;src:url('file://${fonts}/InterTight-Black.woff2');font-weight:900}
@font-face{font-family:IT;src:url('file://${fonts}/InterTight-SemiBold.woff2');font-weight:600}
@font-face{font-family:IT;src:url('file://${fonts}/InterTight-Medium.woff2');font-weight:500}
*{margin:0;box-sizing:border-box}
body{width:${W}px;height:${H}px;overflow:hidden;font-family:IT,sans-serif;position:relative;
  background:${dark ? 'radial-gradient(120% 70% at 50% 0%,#3a8c78 0%,#226452 55%,#173f35 100%)' : 'radial-gradient(120% 70% at 50% 0%,#ffffff 0%,#eef2ea 60%,#dfe8dd 100%)'};
  color:${dark ? '#f4f7f2' : '#14231e'}}
.copy{position:absolute;top:40px;left:0;right:0;height:${PHONE_TOP - 40}px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 90px}
.pill{display:inline-block;font-weight:600;font-size:36px;letter-spacing:.5px;padding:14px 30px;border-radius:999px;margin-bottom:40px;
  background:${dark ? 'rgba(255,255,255,.14)' : 'rgba(47,125,109,.12)'};color:${dark ? '#dff1ea' : '#2f7d6d'}}
h1{font-weight:900;font-size:124px;line-height:1.0;letter-spacing:-3.5px}
p{font-weight:500;font-size:52px;line-height:1.22;margin-top:40px;opacity:${dark ? 0.82 : 0.7}}
.phone{position:absolute;left:${(W - PHONE_W) / 2}px;top:${PHONE_TOP}px;width:${PHONE_W}px;height:${Math.round(2868 * scale) + STATUS_H + BEZEL * 2}px;
  background:#0f1311;border-radius:150px;padding:${BEZEL}px;
  box-shadow:0 60px 120px rgba(10,30,24,${dark ? 0.45 : 0.22}),0 0 0 3px ${dark ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.06)'} inset}
.screen{width:100%;height:100%;border-radius:126px;overflow:hidden;background:#f2f2f7;position:relative}
.status{height:${STATUS_H}px;display:flex;align-items:center;justify-content:space-between;padding:0 ${Math.round(86 * scale * 3 / 2.2)}px 0 ${Math.round(100 * scale * 3 / 2.2)}px;font:600 ${Math.round(17 * 3 * scale)}px -apple-system,'IT',sans-serif;color:#111}
.island{position:absolute;top:${Math.round(11 * 3 * scale)}px;left:50%;transform:translateX(-50%);width:${Math.round(126 * 3 * scale)}px;height:${Math.round(37 * 3 * scale)}px;background:#000;border-radius:999px}
.shot{display:block;width:100%}
.callout{position:absolute;border-radius:44px;overflow:hidden;box-shadow:0 40px 90px rgba(5,25,20,.35),0 0 0 2px rgba(255,255,255,.6)}
</style></head><body>
<div class="copy">${frame.pro ? '<div class="pill">With TallSoon Pro</div>' : ''}<h1>${esc(frame.title)}</h1><p>${esc(frame.body)}</p></div>
<div class="phone"><div class="screen">
  <div class="status"><span>9:41</span>${statusIcons()}</div><div class="island"></div>
  <img class="shot" src="${img}">
</div></div>
${callout}
</body></html>`;
}

const PHONE_TOP = 940;

function statusIcons() {
  const s = Math.round(3 * scale * 17);
  return `<span style="display:flex;gap:${Math.round(s * 0.35)}px;align-items:center">
<svg width="${s * 1.1}" height="${s * 0.7}" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
<svg width="${s}" height="${s * 0.72}" viewBox="0 0 16 12"><path d="M8 2.5c2.4 0 4.6.9 6.2 2.5l1.3-1.3A10.5 10.5 0 0 0 8 .6 10.5 10.5 0 0 0 .5 3.7L1.8 5A8.7 8.7 0 0 1 8 2.5Zm0 3.8c1.4 0 2.6.5 3.6 1.4l1.3-1.3A7 7 0 0 0 8 4.4a7 7 0 0 0-4.9 2l1.3 1.3c1-.9 2.2-1.4 3.6-1.4Zm0 3.7 2.1-2.1A3 3 0 0 0 8 7.1a3 3 0 0 0-2.1.8L8 10Z"/></svg>
<svg width="${s * 1.55}" height="${s * 0.72}" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="#111" opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2"/><rect x="24.5" y="4.5" width="1.6" height="4" rx=".8" opacity=".4"/></svg></span>`;
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  for (const [index, frame] of frames.entries()) {
    const img = `file://${path.resolve(rawDir, `${frame.raw}.png`)}`;
    const html = path.resolve(outDir, `.frame-${index}.html`);
    fs.writeFileSync(html, page(frame, img));
    await p.goto(`file://${html}`);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
    const file = path.join(outDir, `${String(index + 1).padStart(2, '0')}-${frame.raw}.png`);
    await p.screenshot({ path: file });
    fs.rmSync(html);
    console.log('composed', file);
  }
  await browser.close();
})().catch((e) => { console.error('COMPOSE ERROR', e.message); process.exit(1); });
