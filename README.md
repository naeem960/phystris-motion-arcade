# Phystris Motion Arcade

An independent browser-based falling-block game with camera, keyboard and touch controls. Start with **Play now** or enable the camera and follow the posture prompts.

Run locally with Node 22.

```sh
npm run dev
npm test
npm run build
node scripts/serve.mjs dist
```

The server prints a loopback URL. Camera access requires localhost or a secure HTTPS origin. On the first camera session, the browser downloads the MediaPipe runtime and pose model.

Use arrow keys to move and soft drop, Z and Up to rotate, Space to drop, C to hold, and P to pause. On camera, lean, raise either hand, raise both hands, cross wrists or extend both arms. Choose Chill for slower play or Practice to remove gravity. Scores are stored locally by mode and input type.

See [architecture](ARCHITECTURE.md), [research](RESEARCH.md), [test report](TEST_REPORT.md), and [deployment](DEPLOYMENT.md).

## Online play

Run npm run build followed by node scripts/serve.mjs dist. The local server includes the online API and an in-memory SQLite database. Set PHYSTRIS_DB to an ignored local SQLite file to retain profiles and results across server restarts. Open two browser profiles for an independent two-player session.

Use Online to create or join a private room, or start a ranked solo run. A guest can play immediately. An optional profile uses a high-entropy recovery key to retain match history and win/loss totals across browsers. Keep that key private. Friend video rooms require consent from both peers and microphones start muted. Voice/video uses peer-to-peer WebRTC with STUN, so some networks may require a TURN service. Solo play remains available offline after the browser caches the application.

Run npm ci and npm run test:e2e after installing Playwright browsers to exercise room synchronization, fallback UI, and offline behavior.
