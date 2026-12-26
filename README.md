# VISION AI

A standalone, browser-only computer-vision application built with React, TypeScript, Vite and RF-DETR Seg Nano.

## Current capabilities

- No account, authentication provider, database, backend or server API required
- Camera preview appears as soon as browser permission is granted; model loading happens after the preview starts
- Live instance segmentation with RF-DETR Seg Nano
- Per-object pixel masks and shape-following contours without rectangular bounding-box overlays
- WebGPU-preferred inference with WASM fallback
- Lower-resolution camera capture to reduce preview and mask-rendering overhead
- Segmentation model cached by the browser after its first download
- Adaptive frame scheduling with inference-latency reporting and no parallel inference on the same stream
- Detection labels, confidence scores and session-only statistics held in memory
- Optional locally generated detection sound, off by default

## Architecture

- **Web app:** React + TypeScript + Vite, deployable to Vercel as a static site
- **Live segmentation:** RF-DETR Seg Nano ONNX in the browser using `yolo-onnx-web`
- **Storage:** none; detection statistics reset when the page is refreshed or closed

Camera frames and continuous segmentation stay in the browser. No camera frames or detection metadata are sent to a backend.

## Local setup

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Run `npm run dev` and open the local Vite URL.
4. Run `npm run typecheck` and `npm run build` before submitting changes.

No environment variables or API keys are required.

## Camera performance notes

- The camera preview starts before the segmentation model is downloaded or initialized.
- The first model download is approximately 123 MB. The app stores a copy in browser Cache Storage when available, and subsequent starts can reuse the cached model.
- The camera requests a 640×480 stream by default (with browser-selected fallbacks), reducing preview and mask-rendering work compared with a 1280×720 stream.
- WebGPU is preferred when supported. WASM is the compatibility fallback and can be substantially slower, especially on mobile or older hardware.
- Actual inference speed depends on the device, browser, GPU driver, thermal state and execution provider. No fixed FPS guarantee is made.

## Privacy and limitations

- Camera access is explicit and can be stopped at any time.
- Live RF-DETR inference and detection statistics run locally in the browser.
- No authentication, database, analytics service, telemetry endpoint or cloud storage is configured by this app.
- The model itself is downloaded from Hugging Face on first use; the app does not upload camera frames or detection results.
- The COCO-trained RF-DETR model recognizes a fixed set of categories, not every object in the world.
- Detection sound is generated locally by the browser and is off by default.

## Deployment

Deploy the repository to Vercel using the Vite preset, `npm run build` as the build command and `dist` as the output directory. No environment variables are needed.

## Open-source components

See [docs/OPEN_SOURCE.md](docs/OPEN_SOURCE.md) for upstream repositories, licenses and model notes. ByteTrack is a possible future tracking layer for stable object IDs; it does not make the segmentation model itself run faster.
