import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve('dist');
const screenshots = resolve('artifacts');
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const server = createServer(async (request, response) => {
  const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  const relativePath = pathname.endsWith('/') ? `${pathname}index.html` : extname(pathname) ? pathname : `${pathname}/index.html`;
  const filePath = resolve(root, `.${relativePath}`);
  if (!filePath.startsWith(`${root}${sep}`)) {
    response.writeHead(400).end();
    return;
  }
  try {
    const data = await readFile(filePath);
    response.writeHead(200, { 'content-type': contentTypes[extname(filePath)] ?? 'application/octet-stream' }).end(data);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('The local smoke-test server did not start.');
const origin = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
const pageErrors = [];
const consoleErrors = [];
const externalRequests = [];
const dialogs = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
page.on('request', (request) => { if (new URL(request.url()).origin !== origin) externalRequests.push(request.url()); });
page.on('dialog', async (dialog) => { dialogs.push(dialog.type()); await dialog.dismiss(); });

try {
  const routes = ['/', '/height-predictor/', '/method/', '/pricing/', '/privacy/', '/terms/', '/health-disclaimer/', '/support/', '/r/?h=171-181&u=cm'];
  const routeStatuses = {};
  for (const route of routes) {
    const response = await page.goto(`${origin}${route}`);
    routeStatuses[route] = response?.status() ?? 0;
    assert.equal(routeStatuses[route], 200, `${route} should return HTTP 200`);
    // A strict policy: hashed scripts only, no inline script allowance. Violations surface as console errors.
    const csp = await page.locator('meta[http-equiv="content-security-policy"]').getAttribute('content');
    assert.match(csp ?? '', /script-src 'self' 'sha256-/, `${route} should ship a hashed script-src policy`);
    assert.doesNotMatch(csp ?? '', /script-src[^;]*'unsafe-inline'/, `${route} must not allow inline scripts`);
  }

  await page.goto(`${origin}/privacy/`);
  assert.match(await page.locator('main').innerText(), /Bosphorus Elevate LLC/);
  assert.match(await page.locator('main').innerText(), /RevenueCat/);
  await page.goto(`${origin}/support/`);
  assert.equal(await page.locator('main a[href="mailto:support@tallsoon.pro"]').count(), 1);

  await page.goto(`${origin}/`);
  const schemaTypes = await page.locator('script[type="application/ld+json"]').evaluateAll((nodes) => nodes.map((node) => JSON.parse(node.textContent ?? '{}')['@type']));
  assert.deepEqual(schemaTypes, ['WebApplication', 'MobileApplication', 'FAQPage', 'Organization']);
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://tallsoon.pro/');
  const storeLinks = await page.locator('a[data-store-link]').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  assert.ok(storeLinks.length >= 3 && storeLinks.every((href) => href === 'https://apps.apple.com/us/app/tallsoon/id6824177611'), 'App Store links should point at the TallSoon listing');
  assert.equal(await page.locator('#get-the-app h2').innerText(), 'Get TallSoon.');
  // Playground: mother 163, father 195, boy → (163 + 195 + 13) / 2 = 185.5 cm.
  await page.locator('#try-it input[name="father"]').fill('195');
  await page.locator('#try-it .play-segmented').first().locator('label').nth(1).click();
  await page.locator('#try-it .play-units label').nth(1).click();
  await page.waitForFunction(() => document.querySelector('#try-it [data-out="target"]')?.textContent === '186 cm', null, { timeout: 5000 });
  assert.equal(await page.locator('#try-it [data-out="range"]').innerText(), 'Likely range 177 cm to 194 cm');
  const settleImages = async () => {
    await page.evaluate(() => new Promise((resolveFrame) => requestAnimationFrame(() => requestAnimationFrame(resolveFrame))));
    await page.locator('img').evaluateAll((images) => Promise.all(images.map((image) => {
      image.loading = 'eager';
      return image.decode();
    })));
  };
  await settleImages();
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: `${screenshots}/home-light-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await settleImages();
  await page.locator('.parent-story').scrollIntoViewIfNeeded();
  assert.equal(await page.locator('.story-photo img').evaluate((image) => image.naturalWidth > 0), true, 'the parent-story image must load');
  await page.screenshot({ path: `${screenshots}/parent-story-desktop.png` });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: `${screenshots}/home-light-desktop.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await settleImages();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.screenshot({ path: `${screenshots}/home-dark-mobile.png`, fullPage: true });
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, `the ${width}px layout should not overflow horizontally`);
  }
  await page.setViewportSize({ width: 320, height: 800 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  assert.equal(overflow, false, 'the 320px layout should not overflow horizontally');

  await page.goto(`${origin}/height-predictor/`);
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://tallsoon.pro/height-predictor', 'canonical URLs carry no trailing slash');
  assert.equal(await page.locator('meta[name="robots"]').count(), 0, 'the calculator stays indexable');
  const fillMetricProfile = async () => {
    await page.locator('[name="heightUnit"]').selectOption('cm');
    await page.locator('[name="heightCm"]').fill('150');
    await page.locator('[name="motherCm"]').fill('165');
    await page.locator('[name="fatherCm"]').fill('180');
  };
  const calculate = () => page.getByRole('button', { name: /See my free estimate/ }).click();
  await fillMetricProfile();
  await calculate();
  const noWeightResult = await page.locator('#result').innerText();
  assert.match(noWeightResult, /Add weight to enable Khamis–Roche/);
  assert.doesNotMatch(noWeightResult, /Khamis–Roche:/);
  assert.match(noWeightResult, /Mid-parental height:/);
  assert.match(noWeightResult, /Percentile projection:/);

  await page.locator('[name="weight"]').fill('45');
  assert.equal(await page.locator('#result').isVisible(), false, 'editing an input must hide the old result');
  await calculate();
  const withWeightResult = await page.locator('#result').innerText();
  assert.match(withWeightResult, /Khamis–Roche:/);

  await page.locator('[name="motherCm"]').fill('');
  await calculate();
  assert.match(await page.locator('[data-result-parent]').innerText(), /One parent’s height was not entered/);
  await page.locator('[name="fatherCm"]').fill('');
  await calculate();
  assert.equal(await page.locator('#result').isVisible(), false, 'invalid submissions must hide any previous result');
  assert.match(await page.locator('#form-error').innerText(), /Add at least one parent height/);

  await page.locator('[name="heightUnit"]').selectOption('ftin');
  await page.locator('[name="heightFt"]').fill('4.5');
  await page.locator('[name="heightIn"]').fill('0');
  await page.locator('[name="motherFt"]').fill('5');
  await page.locator('[name="motherIn"]').fill('5');
  await page.locator('[name="fatherFt"]').fill('5');
  await page.locator('[name="fatherIn"]').fill('11');
  await calculate();
  assert.match(await page.locator('#form-error').innerText(), /whole feet/);
  await page.locator('[name="heightFt"]').fill('4');
  await page.locator('[name="heightIn"]').fill('12');
  await calculate();
  assert.match(await page.locator('#form-error').innerText(), /0 to 11 inches/);

  await page.locator('[name="heightUnit"]').selectOption('cm');
  await page.locator('[name="heightCm"]').fill('152');
  await page.locator('[name="heightUnit"]').selectOption('ftin');
  await page.locator('[name="heightUnit"]').selectOption('cm');
  assert.equal(await page.locator('[name="heightCm"]').inputValue(), '152', 'unit round-trip must preserve the metric value');

  await page.goto(`${origin}/r/?h=171-181&u=cm`);
  assert.equal(await page.locator('[data-share-range]').innerText(), '171–181 cm');
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex', 'shared result links stay out of search results');
  await page.goto(`${origin}/r/?h=%3Cscript%3Ealert(1)%3C%2Fscript%3E&u=cm`);
  assert.equal(await page.locator('[data-share-error]').isVisible(), true, 'invalid share parameters should show an error');
  assert.deepEqual(dialogs, [], 'share parameters must never execute as markup or script');

  assert.deepEqual(pageErrors, [], 'there should be no uncaught browser errors');
  assert.deepEqual(consoleErrors, [], 'there should be no browser console errors');
  assert.deepEqual(externalRequests, [], 'the local site should make no external requests');
  console.log(JSON.stringify({ routeStatuses, schemaTypes, overflow, screenshots, noWeightMethods: ['Mid-parental height', 'Percentile projection'], weightEnablesKhamisRoche: true, unknownParentCovered: true, invalidImperialInputsRejected: true, precisionRoundTrip: '152 cm preserved', shareQueryCovered: true, invalidShareRejected: true, pageErrors, consoleErrors, externalRequests, dialogs }, null, 2));
} finally {
  await browser.close();
  await new Promise((resolveClose, rejectClose) => server.close((error) => error ? rejectClose(error) : resolveClose()));
}
