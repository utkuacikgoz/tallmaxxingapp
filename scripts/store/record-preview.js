// Records the App Store app preview (886 x 1920, 30 fps) from the real web build.
// Part 1: a fresh install goes from the first question to the result.
// Part 2: a profile with the synthetic demo child shows Growth and Today.
// Usage: node scripts/store/record-preview.js <freshProfileDir> <demoProfileDir> <outDir>
// Frames come from the Chrome screencast; ffmpeg encodes them (see docs/SCREENSHOTS.md).
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const [freshDir, demoDir, outDir = 'artifacts/store/preview'] = process.argv.slice(2);
const origin = process.env.STORE_ORIGIN || 'http://localhost:8081';
const FPS = 30;

async function record(profileDir, framesDir, script) {
  fs.mkdirSync(framesDir, { recursive: true });
  const ctx = await chromium.launchPersistentContext(profileDir, {
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    viewport: { width: 443, height: 960 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US', colorScheme: 'light',
  });
  // Chrome's keyboard focus ring is a browser artifact; the iPhone app never draws it.
  await ctx.addInitScript(() => {
    const add = () => { const style = document.createElement('style'); style.textContent = '*:focus,*:focus-visible{outline:none!important}'; document.head.appendChild(style); };
    if (document.head) add(); else document.addEventListener('DOMContentLoaded', add);
  });
  const page = ctx.pages()[0] || (await ctx.newPage());
  page.setDefaultTimeout(20000);
  const frames = [];
  const cdp = await ctx.newCDPSession(page);
  let recording = false;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    if (recording) {
      const file = path.join(framesDir, `${String(frames.length).padStart(5, '0')}.jpg`);
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
      frames.push({ file, t: metadata.timestamp });
    }
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
  });
  const api = {
    page,
    wait: (ms) => page.waitForTimeout(ms),
    tap: async (id) => { await page.getByTestId(id).first().click(); },
    type: async (id, text) => { await page.getByTestId(id).click(); await page.getByTestId(id).pressSequentially(text, { delay: 110 }); },
    start: async () => {
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 886, maxHeight: 1920, everyNthFrame: 1 });
      recording = true;
    },
  };
  await script(api);
  recording = false;
  await cdp.send('Page.stopScreencast');
  // Hold the last frame so the clip ends on it.
  frames.push({ file: frames[frames.length - 1].file, t: frames[frames.length - 1].t + 0.5 });
  await ctx.close();
  // Constant 30 fps: repeat each frame until the next one arrives.
  const list = frames.slice(0, -1).map((f, i) => `file '${f.file}'\nduration ${Math.max(frames[i + 1].t - f.t, 1 / FPS).toFixed(4)}`).join('\n');
  const listFile = path.join(framesDir, 'list.txt');
  fs.writeFileSync(listFile, `${list}\nfile '${frames[frames.length - 1].file}'\n`);
  return listFile;
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const work = path.join(outDir, 'work');
  fs.rmSync(work, { recursive: true, force: true });

  const part1 = await record(freshDir, path.join(work, 'p1'), async ({ page, wait, tap, type, start }) => {
    await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
    await wait(1500);
    await start();
    await wait(700);
    await tap('welcome-start'); await wait(650);
    await tap('role-parent'); await wait(650);
    await tap('sex-female'); await wait(650);
    await page.getByRole('button', { name: 'Enter date with keyboard instead' }).click(); await wait(250);
    await type('birth-typed', `03${new Date().getFullYear() - 11}`); await wait(350);
    await tap('birth-continue'); await wait(650);
    await type('height-field-ft', '4'); await type('height-field-in', '9.5'); await wait(300);
    await tap('height-continue'); await wait(650);
    await type('weight-field', '84'); await wait(250);
    await tap('weight-continue'); await wait(650);
    await type('parent-mother-ft', '5'); await type('parent-mother-in', '5');
    await type('parent-father-ft', '5'); await type('parent-father-in', '11'); await wait(350);
    await tap('parents-continue'); await wait(650);
    await tap('puberty-grewALot'); await wait(350);
    await tap('puberty-continue'); await wait(600);
    await tap('sleep-8-9'); await wait(600);
    await tap('goal-fullHeight'); await wait(900);
    await tap('see-result');
    await page.getByTestId('result-hero').waitFor({ state: 'visible' });
    await wait(2500);
    await page.mouse.move(220, 600);
    for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 45); await wait(40); }
    await wait(1100);
  });

  const part2 = await record(demoDir, path.join(work, 'p2'), async ({ page, wait, start }) => {
    await page.goto(`${origin}/family`, { waitUntil: 'networkidle' });
    await wait(2500);
    await page.getByText('US', { exact: true }).first().click();
    await page.goto(`${origin}/growth`, { waitUntil: 'networkidle' });
    await wait(3000);
    await start();
    await wait(2300);
    await page.getByRole('tab', { name: /Today/ }).first().click().catch(() => page.goto(`${origin}/`));
    await wait(1400);
    const habits = page.locator('[data-testid^="habit-"]');
    // The demo profile starts the day with no habits ticked; three keep the streak going.
    for (let i = 0; i < 3; i++) { await habits.nth(i).click(); await wait(550); }
    await wait(1700);
  });

  const out = path.join(outDir, 'tallsoon-app-preview-886x1920.mp4');
  const encode = (list, file) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list,
    '-vf', `scale=886:1920:flags=lanczos,fps=${FPS},format=yuv420p`, '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.0', '-preset', 'slow', '-crf', '16', '-r', String(FPS), file]);
  const p1 = path.join(work, 'p1.mp4');
  const p2 = path.join(work, 'p2.mp4');
  encode(part1, p1);
  encode(part2, p2);
  // App previews need a stereo audio track, so a silent one is added.
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', p1, '-i', p2, '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0[v]', '-map', '[v]', '-map', '2:a', '-shortest',
    '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.0', '-preset', 'slow', '-crf', '16', '-r', String(FPS), '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out]);
  fs.rmSync(work, { recursive: true, force: true });
  console.log('preview', out);
})().catch((e) => { console.error('PREVIEW ERROR', e.message); process.exit(1); });
