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
