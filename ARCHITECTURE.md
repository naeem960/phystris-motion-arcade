# Architecture

The static browser application uses native modules, Canvas 2D and a fixed-step game simulation. The engine takes logical actions and integer seeds. Rendering reads engine state without mutating it. The UI owns game phase transitions, input repetition, partial tracking recovery and sound activation.

The camera module manages one local stream and one MediaPipe detector per session. The inference scheduler skips duplicate video frames and lowers its sampling rate on slow devices. The gesture module normalizes by observed shoulder width and calibrates the neutral center from median samples. It gates discrete actions behind neutral resets, resolves mutually exclusive poses, and allows repeats for sustained movement. The camera module attempts GPU initialization first and falls back to CPU. Inference currently runs on the main thread.

Audio uses synthesized Web Audio tones. Settings and recent game history are localStorage records. The service worker caches the shell and, once observed by the worker, the versioned MediaPipe resources. The game shell requires no backend.

## Online release

The authoritative server reuses the same Game engine and advances it at 60 fixed ticks per second. Room joins get a different high-entropy access token for each seat. A shared seed controls both piece sequences. Client actions use monotonically increasing sequence numbers and a server-side budget. The server calculates scores, player results and capped garbage attacks. Browser snapshots read actual playfields, with short active polling and a slower lobby cadence. Room state supports a reconnect grace period and expires. Browser-selected categories are enforced by the UI. A modified client can still impersonate an input category or automate allowed input at the protocol level.

SQLite stores rooms, profiles and finished results. Node uses the built-in SQLite adapter for local QA. The Cloudflare Worker routes same-origin API requests to a SQLite Durable Object. Daily cutoffs are UTC and weekly cutoffs begin Mondays UTC. Guest play is independent of optional recovery-key profiles. WebRTC media stays between peers. The service relays short-lived signaling data, never media packets.
