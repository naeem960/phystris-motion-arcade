# Test report

The Node suite passed all 10 tests on Node 22.16.0. It covers deterministic piece generation, movement and rotation, hold and drop, collision and line scoring, combos, game states, gravity, landmark confidence, calibration, conflicts, repeat, tracking loss and a mocked camera permission failure. The production asset build passed.

## Browser matrix

Playwright 1.65.2 tested the same solo game in Chromium, Firefox and WebKit at 360 × 800, 390 × 844, 768 × 1024, 1366 × 768 and 1920 × 1080 CSS pixels. The tests check horizontal overflow, starting a game, keyboard movement, pointer drop, scoring, pause, and uncaught exceptions. Camera-denial and offline-reload scenarios are included. WebKit on Windows does not expose canvas.captureStream in this harness, so the generated-stream scenario conditionally skips when that browser capability is absent. Chromium and Firefox passed the generated-stream scenario, including simulated gestures, tracking pause, recovery and camera cleanup.

The opt-in Chromium smoke test fetched the real MediaPipe runtime, WASM and model and processed video from Chromium’s generated camera. The gesture-flow tests use synthetic landmark data. On the smoke-test host, solo rendering measured a 16.7 ms median and 16.7 ms 95th-percentile animation-frame interval over 121 samples at 1366 × 768 after the camera was disabled. Browser viewport tests do not establish physical iPhone, Android or tablet compatibility. Physical gesture accuracy, GPU-versus-CPU comparison and pose throughput remain unmeasured.

## Reproduction

Run npm ci, npx playwright install, and npm run test:e2e. The tests write screenshots to test-results. To smoke-test real model loading against an accessible server, run node scripts/vision-smoke.mjs followed by the server URL.
