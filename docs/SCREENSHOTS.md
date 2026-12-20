# Debug screenshot data

Use a **debug development build without RevenueCat keys**. From the free result, enter the tabs,
open Family and use “Load Demo Data” in the debug section. Confirming creates a separate synthetic
child with six measurements and two weeks of habits, then selects it. It does not overwrite an
existing child. The operation is idempotent; “Remove Demo Data” removes only the reserved demo child
and restores the mock entitlement. The entry and seed function are guarded by `__DEV__` and the
mock service; native release builds cannot enable this mode.

Capture Today, Growth, Plan and Family in light and dark on:

- a 6.9-inch iPhone simulator/device accepted by the current App Store screenshot specifications;
- a 6.5-inch iPhone simulator/device accepted by App Store Connect;
- an Android phone/emulator at the intended Play screenshot size.

Use the simulator/device's native screenshot function, with notification prompts dismissed and
only the synthetic profile visible. Confirm the current dimensions in the store console before
uploading. No store screenshots or screenshot uploads are implied by adding the debug mode.

For a dedicated iOS simulator, `xcrun simctl io <device-udid> screenshot /tmp/tallsoon-growth.png`
captures the displayed native screen. Verify that no real child data or developer menus appear.
Do not use browser exports as evidence of native screen-reader or system-permission behavior.

## App Store screenshots and app preview (web pipeline)

`scripts/store/` rebuilds the 6.9-inch App Store set (1320 x 2868) and the app preview
(886 x 1920, 30 fps, H.264 with a silent stereo track, under 30 s) from the real app running in
Chromium. The child is fictional ("Maya", 11) and purchases use the web mock store. Captions and
frame order live in `scripts/store/compose.js`; frames that show Pro features carry a
"With TallSoon Pro" label.

1. Seed a browser profile through the Expo dev server, which exposes the app's own database modules:
   `cd apps/mobile && EXPO_OFFLINE=1 npx expo start --web --port 8081`, then
   `node scripts/store/capture.js seed /tmp/store-profile`. Stop the dev server and restore
   `apps/mobile/tsconfig.json` if Expo rewrote it.
2. Serve the production web build on the same origin so the profile keeps its data:
   `cd apps/mobile && EXPO_OFFLINE=1 npx expo export -p web --output-dir dist-shots`, then
   `node scripts/qa/serve.js apps/mobile/dist-shots 8081`.
3. Capture: `node scripts/store/capture.js capture /tmp/store-profile artifacts/store/raw`.
4. Compose: `node scripts/store/compose.js artifacts/store/raw artifacts/store/final`.
5. Preview: `node scripts/store/record-preview.js /tmp/store-fresh <copy of the seeded profile> artifacts/store/preview`.
   Use an empty folder for the first argument; the second must be a fresh copy of the seeded
   profile so today's habits start unticked.

In the sandbox, set `CHROMIUM_PATH=/opt/pw-browsers/chromium`. The paywall and share card are
left out: on web the paywall shows placeholder prices from the mock store, and the share card
does not render as it does on iPhone.
