# Test report

The Node suite passed all 10 tests on Node 22.16.0. It covers deterministic piece generation, movement and rotation, hold and drop, collision and line scoring, combos, game states, gravity, landmark confidence, calibration, conflicts, repeat, tracking loss and a mocked camera permission failure. The production asset build passed.

## Browser matrix

Playwright 1.65.2 tested the same solo game in Chromium, Firefox and WebKit at 360 × 800, 390 × 844, 768 × 1024, 1366 × 768 and 1920 × 1080 CSS pixels. The tests check horizontal overflow, starting a game, keyboard movement, pointer drop, scoring, pause, and uncaught exceptions. Camera-denial and offline-reload scenarios are included. WebKit on Windows does not expose canvas.captureStream in this harness, so the generated-stream scenario conditionally skips when that browser capability is absent. Chromium and Firefox passed the generated-stream scenario, including simulated gestures, tracking pause, recovery and camera cleanup.

The opt-in Chromium smoke test fetched the real MediaPipe runtime, WASM and model and processed video from Chromium’s generated camera. The gesture-flow tests use synthetic landmark data. On the smoke-test host, solo rendering measured a 16.7 ms median and 16.7 ms 95th-percentile animation-frame interval over 121 samples at 1366 × 768 after the camera was disabled. Browser viewport tests do not establish physical iPhone, Android or tablet compatibility. Physical gesture accuracy, GPU-versus-CPU comparison and pose throughput remain unmeasured.

## Reproduction

Run npm ci, npx playwright install, and npm run test:e2e. The tests write screenshots to test-results. To smoke-test real model loading against an accessible server, run node scripts/vision-smoke.mjs followed by the server URL.

## Online release candidate

The Playwright matrix recorded 27 passes and 3 capability or fixture skips across Chromium, Firefox and WebKit. Two independent browser contexts played a real server-backed match in all three engines, including invite join, a synchronized start, score and opponent board updates, page reload and reconnect, results, and a rematch. Chromium also passed the generated WebRTC media test, including both-player consent, microphone mute state, camera mute, and consent withdrawal. The synthetic WebRTC fixture is Chromium-only. Windows WebKit skipped the generated motion camera test because it lacks canvas.captureStream. Permission-denial and offline-shell tests passed in all three engines.

Node passed 17 tests covering the game, motion, all solo mode rules, server play, replay protection, reconnect, video signaling consent, ranking persistence, request origin checks and payload rejection. Wrangler dry-run recognized the static assets and the SQLite Durable Object binding. The updated real MediaPipe smoke again processed synthetic camera frames. Chromium solo rendering measured 16.7 ms median and p95 over 121 samples after the camera was disabled. Physical human movement, cross-network WebRTC, and production online tests remain outstanding.
The Chromium two-player test also passed directly against the local Cloudflare Worker and SQLite Durable Object emulator. It covered leaving the room and verified that the departed client stopped polling.

Cloudflare rewrites index.html to the canonical root. A Worker-specific offline reload initially failed when the service worker replayed that redirect. The root cache fallback fixed the failure and the Chromium retest passed. The Firefox two-context cleanup rerun passed after setting a separate 60-second budget for the two-match scenario.

A Node stress sample created, joined and left 480 rooms across 12 simulated expiry windows. Only the newly created room remained after the final cleanup. Post-GC JavaScript heap was 495,424 bytes above baseline, and the run took 259 ms on this host. This sample checks retention over repeated room expiry. It does not establish long-running production memory behavior.
