# Architecture

The static browser application uses native modules, Canvas 2D and a fixed-step game simulation. The engine takes logical actions and integer seeds. Rendering reads engine state without mutating it. The UI owns game phase transitions, input repetition, partial tracking recovery and sound activation.

The camera module manages one local stream and one MediaPipe detector per session. The inference scheduler skips duplicate video frames and lowers its sampling rate on slow devices. The gesture module normalizes by observed shoulder width and calibrates the neutral center from median samples. It gates discrete actions behind neutral resets, resolves mutually exclusive poses, and allows repeats for sustained movement. The camera module attempts GPU initialization first and falls back to CPU. Inference currently runs on the main thread.

Audio uses synthesized Web Audio tones. Settings and recent game history are localStorage records. The service worker caches the shell and, once observed by the worker, the versioned MediaPipe resources. The game shell requires no backend.
