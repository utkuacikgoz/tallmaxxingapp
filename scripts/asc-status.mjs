#!/usr/bin/env node
// Read-only App Store Connect status report: version, attached build, latest builds, review
// submissions, subscriptions (state, review screenshot, notes) and screenshot sets.
// Needs ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 and ASC_APP_ID. Makes GET requests only.
import { createPrivateKey, sign } from 'node:crypto';

const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, ASC_APP_ID } = process.env;
for (const [k, v] of Object.entries({ ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, ASC_APP_ID })) {
  if (!v) throw new Error(`Missing ${k}`);
}

const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' });
  const body = b64({ iss: ASC_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
  const key = createPrivateKey(ASC_KEY_P8.includes('BEGIN') ? ASC_KEY_P8 : Buffer.from(ASC_KEY_P8, 'base64').toString());
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${sig.toString('base64url')}`;
}
const auth = token();
async function get(path) {
  const res = await fetch(`https://api.appstoreconnect.apple.com${path}`, { headers: { Authorization: `Bearer ${auth}` } });
  if (!res.ok) return { error: `${res.status} ${(await res.text()).slice(0, 300)}` };
  return res.json();
}
const line = (...a) => console.log(...a);

line('== App Store versions (iOS)');
const versions = await get(`/v1/apps/${ASC_APP_ID}/appStoreVersions?filter[platform]=IOS&limit=5`);
for (const v of versions.data ?? []) {
  line(`- ${v.attributes.versionString}: ${v.attributes.appStoreState ?? v.attributes.appVersionState}`);
  const build = await get(`/v1/appStoreVersions/${v.id}/build`);
  line(`  attached build: ${build.data ? `${build.data.attributes.version} (uploaded ${build.data.attributes.uploadedDate}, ${build.data.attributes.processingState})` : 'none'}`);
  const locs = await get(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`);
  for (const loc of locs.data ?? []) {
    const sets = await get(`/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets`);
    for (const set of sets.data ?? []) {
      const shots = await get(`/v1/appScreenshotSets/${set.id}/appScreenshots`);
      line(`  screenshots ${loc.attributes.locale} ${set.attributes.screenshotDisplayType}: ${(shots.data ?? []).map((s) => `${s.attributes.fileName} [${s.attributes.assetDeliveryState?.state}]`).join(', ') || 'none'}`);
    }
  }
}
if (versions.error) line(versions.error);

line('\n== Latest builds');
const builds = await get(`/v1/builds?filter[app]=${ASC_APP_ID}&sort=-uploadedDate&limit=4`);
for (const b of builds.data ?? []) {
  line(`- build ${b.attributes.version}: ${b.attributes.processingState}, uploaded ${b.attributes.uploadedDate}, expired=${b.attributes.expired}, nonExemptEncryption=${b.attributes.usesNonExemptEncryption}`);
}
if (builds.error) line(builds.error);

line('\n== Review submissions');
const subs = await get(`/v1/reviewSubmissions?filter[app]=${ASC_APP_ID}&limit=5`);
for (const s of subs.data ?? []) line(`- ${s.id}: ${s.attributes.state}, submitted ${s.attributes.submittedDate ?? '-'}`);
if (subs.error) line(subs.error);

line('\n== Subscriptions');
const groups = await get(`/v1/apps/${ASC_APP_ID}/subscriptionGroups`);
for (const g of groups.data ?? []) {
  line(`group ${g.attributes.referenceName}`);
  const list = await get(`/v1/subscriptionGroups/${g.id}/subscriptions?limit=20`);
  for (const sub of list.data ?? []) {
    const a = sub.attributes;
    line(`- ${a.productId} (${a.name}): ${a.state}, period ${a.subscriptionPeriod}`);
    line(`  review note: ${(a.reviewNote ?? '').replace(/\s+/g, ' ').slice(0, 300) || '(none)'}`);
    const shot = await get(`/v1/subscriptions/${sub.id}/appStoreReviewScreenshot`);
    line(`  review screenshot: ${shot.data ? `${shot.data.attributes.fileName} [${shot.data.attributes.assetDeliveryState?.state}]` : 'none'}`);
    const intro = await get(`/v1/subscriptions/${sub.id}/introductoryOffers?limit=1`);
    line(`  introductory offer: ${intro.data?.length ? intro.data[0].attributes.offerMode + ' ' + intro.data[0].attributes.duration : 'none'}`);
  }
}
if (groups.error) line(groups.error);
