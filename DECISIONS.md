# Decisions

## No free trial (2026-11-06)
- App Review rejected the build under Guideline 3.1.2: the purchase screen's toggle to add or remove a free trial was judged confusing. The owner chose to drop the trial entirely rather than make it part of the Annual offer.
- The paywall now sells exactly two plans, Annual and Weekly, each billed from the day of purchase. There's no toggle, and no trial wording in the purchase flow or on the website pricing page.
- The billing service buys only the `$rc_annual` / `$rc_weekly` packages (Android: explicit base plans). It never offers or buys `annual_trial` or a tagged Play trial offer, even if one is still configured. iOS refuses an offering whose annual or weekly product carries an introductory offer, so a trial can't slip back in through store configuration.
- The trial-ending reminder code is kept and only fires if a store reports `periodType === TRIAL`. That no longer happens from our purchase flow.
- Guideline 2.3.7: store screenshots must not mention prices or "free" (including captions such as "free estimate"). Prices belong in the description, not screenshots.

## Switch row alignment (2026-10-19)
- The installed React Native iOS Switch applies alignSelf:flex-start internally. Explicitly center it within its row rather than adding a vertical transform or fixed offset. Apply the same correction to shared rows so wrapped labels and accessibility sizes remain aligned.
- Subscription review uses the owner's genuine, unedited full-size paywall capture. (Superseded for the trial: see "No free trial". Re-capture the paywall without the toggle.)

## Website typography matches Psst (2026-10-19)
- The owner requested typography similar to psstapp.fun. Reuse its licensed self-hosted Inter Tight family and heavy headline hierarchy, with readable supporting text. Preserve TallSoon's established colors, approved short copy and arrow-free rectangular controls.

## Readable estimate explanation (2026-10-19)
- The owner rejected the formula-heavy method sheet and its marketing screenshot. Lead with the actual estimate and range, then explain method inputs in plain language. Keep equations and sources optional but fully accessible; do not change prediction math or hide uncertainty.
- The first four campaign screenshots and revised fifth (“Their estimate. Explained.”) are explicitly approved. Keep their order: free estimate, growth tracking, healthy habits, family profiles, explanation. Do not upload the rejected formula-heavy fifth.

## Async web database bridge (2026-10-19)
- Async startup alone does not protect subsequent synchronous Expo SQLite queries from worker timeouts. Use Drizzle's async SQLite proxy adapter over the local Expo database on web, with the same schema, migration journal and change events. The proxy is an in-process adapter; no SQL or profile data is sent to a server. Keep native storage unchanged.
- Fix the database operation instead of increasing walkthrough timeouts or retrying failed onboarding saves. Keep the loader's presentation delay on success while handling save errors immediately.

## Website copy and controls (2026-10-18)
- The owner prefers website buttons and links without decorative arrows, and rectangular CTAs rather than pills. Keep platform availability as plain text.
- Use short, concrete marketing copy and let actual app screens explain the product. Keep the full legal disclosures accessible separately rather than weakening them to meet a marketing word-count target.

## Public website launch (2026-10-18)
- The owner purchased `tallsoon.pro`, selected Bosphorus Elevate LLC as operator and `support@tallsoon.pro` as contact, and requested Vercel hosting. Use the existing Astro app with Vercel rather than changing hosting providers or duplicating the site.
- Keep domain registration and DNS authority at Hostinger; change website records only and preserve mail records. Point `www` visitors to the canonical apex.
- Publish a coming-soon mobile landing page with real fictional-profile app captures and a working free web calculator. Do not show unavailable download buttons, fabricated social proof, or collect waitlist emails without an implemented flow.
- Legal copy reflects actual local data, backup/export behavior, hosting logs and RevenueCat purchase processing. Do not invent a US state/address or legal certification. Apple standard EULA continues to apply to the iOS download.

- **iOS headers use SDK 58’s native system appearance.** Forced transparency, blur and opaque
  large-title backgrounds hid titles on iOS 26. Keep the system appearance and apply theme text
  colors explicitly; Android retains its themed background.

- **Device feedback takes precedence over the prototype for readability.** Puberty signs are sorted
  by displayed label; None/Not sure stay separate. Helper copy is shortened without removing method
  limitations, privacy assurances or subscription disclosures. Shared buttons provide light feedback;
  selection controls keep their existing selection feedback to avoid duplicate vibrations.

- **TestFlight builds run on GitHub macOS with Xcode and Fastlane** (owner approved). Expo prebuild
  generates the native project locally on the runner. Signing uses a temporary keychain and an
  existing Apple Distribution certificate/profile; uploads use a separate TallSoon App Store Connect
  API key. EAS is optional and is not required by the TestFlight workflow.

- **Browser preview tabs:** Expo SDK 58's browser native-tabs implementation overlays screen headers
  with a floating top menu. A web-only Expo Router bottom-tab layout preserves usable preview/QA.
  Native iOS/Android continue to use the agreed system native tabs.

- **Missing native release store keys fail closed.** Debug builds and web may simulate purchases.
  A native release without a RevenueCat key keeps the free prediction and read-only paid history,
  but cannot show example purchase prices or grant Pro. Production EAS also rejects the build early.

- **Accessible text shades:** keep the brand tint on filled controls/graphics, using its existing
  darker shade for small light-mode text. Darken secondary, error, warning and apricot text shades
  where the approximate system palette missed AA; the brief's contrast requirement takes precedence.
  Large text uses the approved typed birth-date fallback instead of clipping wheel month names.

Choices made where the brief left room, or where the brief was deliberately departed from. Newest first.

- **Unknown-parent range widening is derived, not assumed** (owner asked for a published figure, replacing the prototype's 3.5 cm). The substituted parent's error has SD = the parent's weight in the formula × the SD of adult height for that sex. That SD comes from the bundled CDC 2000 stature-for-age LMS at 20 years (Kuczmarski et al. 2002): 7.14 cm for men, 6.47 cm for women, computed at runtime. It combines in quadrature with the method's own error: `halfWidth = z·√((base/z)² + (w·SD)²)`.
  - Mid-parental (z = 2 for Tanner's ±8.5 cm; w = ½): ±11.1 cm with the father unknown, ±10.7 cm with the mother unknown (was ±12.0).
  - Khamis–Roche (z = 1.645 for the 90% bounds; w = ½ × that row's midparent coefficient): about +1 cm or less.
  - The substituted mean is still NHANES 2015–2018 (161.3 / 175.3 cm, the brief's choice).
  - Still for product review: whether to use local population averages outside the US.
- **App name: TallSoon.** Set in `AppConfig.appName` and in `app.config.ts`.
- **Growth chart is drawn in SVG (react-native-svg + d3-shape), not victory-native/Skia.** The app and the pediatrician PDF draw from one data builder (`buildGrowthChart` in the engine), so they can never disagree. It also renders on web for QA. Tapping a point shows its percentile and z-score. Confetti still uses Skia (react-native-fast-confetti).
- **Native tabs** (`expo-router/native-tabs`): the system tab bar on each OS (SF Symbols on iOS, Material Symbols on Android).
- **Icons** come from `expo-symbols`. It provides SF Symbols on iOS and Material Symbols on Android and web, so there are no custom icon assets.
- **Khamis–Roche age handling:** the nearest half-year row, valid from 4.0 to 17.5 inclusive. Output and range are floored at today's height.
- **Lead method after 17.5 years:** percentile projection, which stays close to today's height. Mid-parental height is still shown. A genetic target below a grown teen's current height would be misleading as a headline.
- **Puberty step age gate:** girls 8–15 and boys 9–16, inclusive of the lower bound and exclusive of the upper (age < 16 and age < 17).
- **Velocity bands** (marked REVIEW): the typical value is the slope of the reference median over the same interval. "Fast" means ≥ max(1.5 × typical, typical + 2) between ages 8 and 17. "Slow" means < 0.5 × typical, when typical is ≥ 2 cm/yr.
- **Bedtime options are age-banded:** 19:30–21:00 under 9, 20:30–22:00 for ages 9–12, and the brief's 21:00–22:30 for teens.
- **Notifications:** at most 2 a day. The morning plan runs Monday–Saturday; Sunday's slot goes to the weekly score.
- **Paywall:** prices always come from the store. The mock service (no RevenueCat key, web, tests) shows "Example prices · placeholder".
- **Result exit for free users:** a plain "Maybe Later" button under the CTA, shown only on first reveal, leads to the tabs. The result stays reachable from Growth.
- **Web DB:** expo-sqlite's first synchronous open times out in browsers while WebAssembly loads, so `client.web.ts` warms up with an async open first. Native is unchanged.
- **Typed routes are off** to keep CI independent of `expo start`'s type generation.

### Notification frequency and activation · 2026-10-19
- Use dated local requests over a rolling 28-day window, plus distant measurement/trial notices, rather than independent repeats. A unified planner can enforce two slots per local date and prioritize trial/measurement notices over routine prompts. The schedule uses at most 58 requests; routine prompts stop after prolonged absence and refill on the next app opening. No push server or child-data analytics is introduced.
- Keep an on-device ledger of scheduled times. Elapsed slots consume today’s allowance even if dismissed or delayed, preventing repeated refreshes or setting changes from adding a third slot. This is a conservative scheduling cap, not a guarantee about the OS’s actual delivery time.
- Activation is one reminder the morning after plan setup, replacing the routine morning prompt, respecting the morning opt-out and cancelled once a habit is checked. Avoid a separate stream of Day 3/7 notifications.
- Route only allowlisted internal destinations after data/navigation initialization; keep compatibility with existing notification identifiers. Reuse the real store price for the same trial expiry offline. Respect the setup opt-out for all routine reminders.
- At expanded Dynamic Type, purchase actions belong in scrollable content and billed prices stack below plan titles. Shared buttons must wrap their complete labels; shared settings switches move below the label when text needs the width.
