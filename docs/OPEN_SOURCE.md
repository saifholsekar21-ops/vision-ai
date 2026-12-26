# Open-source components

VISION AI integrates maintained upstream projects as dependencies instead of bulk-copying repositories into this codebase.

## Integrated

- **MediaPipe Tasks Vision** — `@mediapipe/tasks-vision`, Apache-2.0.
  - Upstream: https://github.com/google-ai-edge/mediapipe
  - Browser examples: https://github.com/google-ai-edge/mediapipe-samples-web
  - Used for on-device object detection in the Live Vision screen.
  - The app downloads the MediaPipe runtime and an EfficientDet Lite0 model when the user starts camera analysis.

## Planned evaluations

- **TanStack Query** — server-state caching if a richer API layer is added.
- **TanStack Table** — detection event history and filtering.
- **ByteTrack** — object identity continuity across frames; evaluate a browser-compatible implementation before adoption.
- **OpenCV.js** — motion analysis only if profiling shows a need beyond MediaPipe.

## Integration policy

- Prefer maintained upstream packages with explicit licenses and security maintenance.
- Check package and model licenses separately.
- Pin compatible versions and keep third-party notices.
- Do not add dependencies without a feature that uses them.
- Do not upload raw camera frames unless a feature requires it and the user explicitly enables it.
