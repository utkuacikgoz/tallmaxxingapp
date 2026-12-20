// Captures raw App Store screens (1320 x 2868) from the real app running on the web.
//
//   seed:    node scripts/store/capture.js seed <profileDir>      (Expo dev server on :8081)
//   capture: node scripts/store/capture.js capture <profileDir> <rawDir>  (production web build on :8081)
//
// Seeding needs the dev server because it calls the app's own database modules through Metro's
// module registry. The seeded child is fictional ("Maya", 11). Capturing then uses the production
// build on the same origin, so the browser profile keeps the data and no dev UI appears.
// Purchases on web always use the mock store; no RevenueCat account is touched.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');
const path = require('path');

const origin = process.env.STORE_ORIGIN || 'http://localhost:8081';
const [mode, profileDir, rawDir = 'artifacts/store/raw'] = process.argv.slice(2);

function launch(dir, scale) {
  return chromium.launchPersistentContext(dir, {
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    // 6.9-inch iPhone in points.
    viewport: { width: 440, height: 956 }, deviceScaleFactor: scale, isMobile: true, hasTouch: true, locale: 'en-US', colorScheme: 'light',
  });
}

async function quietBrowserChrome(ctx) {
  // Hide the dev error toast and Chrome's keyboard focus ring; neither exists in the iPhone app.
  await ctx.addInitScript(() => {
    const add = () => { const s = document.createElement('style'); s.textContent = '#error-toast{display:none!important}*:focus,*:focus-visible{outline:none!important}'; document.head.appendChild(s); };
    if (document.head) add(); else document.addEventListener('DOMContentLoaded', add);
  });
}

async function onboard(page, { units }) {
  const tap = (id) => page.getByTestId(id).first().click();
  await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await tap('welcome-start'); await tap('role-parent'); await page.waitForTimeout(500);
  await tap('sex-female'); await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Enter date with keyboard instead' }).click();
  await page.getByTestId('birth-typed').fill(`03${new Date().getFullYear() - 11}`);
  await tap('birth-continue'); await page.waitForTimeout(700);
  if (units === 'metric') {
    await page.getByTestId('height-unit').getByText('cm', { exact: true }).click();
    await page.getByTestId('height-field').fill('146');
  } else {
    await page.getByTestId('height-field-ft').fill('4');
    await page.getByTestId('height-field-in').fill('9.5');
  }
  await tap('height-continue'); await page.waitForTimeout(700);
  await page.getByTestId('weight-field').fill(units === 'metric' ? '38' : '84');
  await tap('weight-continue'); await page.waitForTimeout(800);
  if (units === 'metric') {
    await page.getByTestId('parent-mother').fill('165');
    await page.getByTestId('parent-father').fill('180');
  } else {
    await page.getByTestId('parent-mother-ft').fill('5'); await page.getByTestId('parent-mother-in').fill('5');
    await page.getByTestId('parent-father-ft').fill('5'); await page.getByTestId('parent-father-in').fill('11');
  }
  return tap;
}

async function seed(dir) {
  const ctx = await launch(dir, 1);
  await quietBrowserChrome(ctx);
  const page = ctx.pages()[0];
  page.setDefaultTimeout(60000);
  const tap = await onboard(page, { units: 'metric' });
  await tap('parents-continue'); await page.waitForTimeout(800);
  await tap('puberty-grewALot'); await tap('puberty-continue'); await page.waitForTimeout(800);
  await tap('sleep-8-9'); await page.waitForTimeout(800);
  await tap('goal-fullHeight'); await page.waitForTimeout(800);
  await tap('see-result'); await page.getByTestId('result-hero').waitFor({ state: 'visible' }); await page.waitForTimeout(2500);
  await tap('get-plan'); await page.waitForTimeout(1500);
  await tap('paywall-cta'); await page.waitForTimeout(3000);
  await tap('bedtime-21:30'); await tap('start-plan');
  await page.getByTestId('today').waitFor({ state: 'visible' });
  const result = await page.evaluate(async () => {
    const modules = globalThis.__r.getModules();
    const list = modules instanceof Map ? [...modules.entries()] : Object.entries(modules);
    const load = (re) => { const hit = list.find(([, m]) => re.test(m.verboseName || '')); if (!hit) throw new Error(`module ${re} not found`); return globalThis.__r(Number(hit[0])); };
    const { db } = load(/^src\/db\/client\.web\.ts$/);
    const schema = load(/^src\/db\/schema\.ts$/);
    const content = load(/packages\/content\/src\/index\.ts$/);
    const { useSettings } = load(/^src\/state\/settings\.ts$/);
    const settings = useSettings.getState();
    const childId = settings.activeChildId;
    await db.update(schema.children).set({ nickname: 'Maya' });
    const iso = (d) => d.toISOString().slice(0, 10);
    const now = new Date();
    const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    // A plausible year for an 11-year-old girl: about 8 cm a year, on the 32nd percentile.
    const heights = [139.2, 140.6, 141.9, 143.3, 144.6];
    const weights = [33.4, 34.3, 35.2, 36.1, 37.0];
    for (let i = 0; i < heights.length; i++) {
      const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 2 * (heights.length - i), Math.min(today.getUTCDate(), 28)));
      await db.insert(schema.measurements).values({ id: `store-shot-m${i}`, childId, date: iso(date), heightCm: heights[i], weightKg: weights[i], note: null }).onConflictDoNothing();
    }
    const band = content.ageBandFor(11);
    for (let offset = 12; offset >= 1; offset--) {
      const day = new Date(today);
      day.setUTCDate(day.getUTCDate() - offset);
      for (const habit of content.habitsForDay(band, iso(day))) {
        await db.insert(schema.habitChecks).values({ id: `store-shot-h${iso(day)}-${habit.key}`, childId, day: iso(day), habitKey: habit.key, done: true, isRestDay: false }).onConflictDoNothing();
      }
    }
    settings.set({ bestStreak: { ...settings.bestStreak, [childId]: 12 } });
    return (await db.select().from(schema.measurements)).length;
  });
  console.log(`seeded ${result} measurements`);
  await ctx.close();
}

async function capture(dir, out) {
  fs.mkdirSync(out, { recursive: true });
  const ctx = await launch(dir, 3);
  await quietBrowserChrome(ctx);
  const page = ctx.pages()[0];
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const go = async (route) => { await page.goto(`${origin}${route}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(3500); };
  const shot = async (name) => { await page.waitForTimeout(800); await page.screenshot({ path: path.join(out, `${name}.png`) }); console.log('shot', name); };
  // The US storefront shows US units.
  await go('/family'); await page.getByText('US', { exact: true }).first().click(); await page.waitForTimeout(800);
  await go('/result'); await shot('result');
  await go('/method'); await shot('method');
  await go('/growth'); await shot('growth');
  await go('/');
  const habits = page.locator('[data-testid^="habit-"]');
  for (let i = 0; i < 3; i++) { await habits.nth(i).click(); await page.waitForTimeout(500); }
  await page.waitForTimeout(2500); await shot('today');
  await go('/plan'); await shot('plan');
  await ctx.close();

  // The parents question needs a fresh install.
  const freshDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'tallsoon-fresh-'));
  const fresh = await launch(freshDir, 3);
  await quietBrowserChrome(fresh);
  const first = fresh.pages()[0];
  first.setDefaultTimeout(20000);
  await onboard(first, { units: 'us' });
  await first.evaluate(() => document.activeElement && document.activeElement.blur());
  await first.waitForTimeout(600);
  await first.screenshot({ path: path.join(out, 'parents.png') });
  await fresh.close();
  fs.rmSync(freshDir, { recursive: true, force: true });
  if (errors.length) throw new Error(errors.join('\n'));
}

(async () => {
  if (mode === 'seed') await seed(profileDir);
  else if (mode === 'capture') await capture(profileDir, rawDir);
  else throw new Error('Use: capture.js seed <profileDir> | capture.js capture <profileDir> <rawDir>');
})().catch((e) => { console.error('CAPTURE ERROR', e.message); process.exit(1); });
