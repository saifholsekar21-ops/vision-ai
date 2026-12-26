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
- Device-aware adaptive inference scheduling based on reported RAM/CPU hints and measured inference duration, with no overlapping inference
- Live completed-inference FPS, smoothed inference latency, model startup duration and browser-reported memory telemetry (where supported)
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
- The camera requests a stream capped at 640×480 (with browser-selected fallbacks), reducing camera decode and mask-rendering work compared with HD capture.
- Inference scheduling adapts to device memory/CPU hints and the observed inference duration. It deliberately slows the sampling cadence when the device cannot keep up, rather than queueing frames and making the interface less responsive.
- The live FPS metric counts completed inference cycles; latency is the smoothed `RunSegmentation` duration; model-ready time includes model download/runtime initialization. The memory metric uses `performance.measureUserAgentSpecificMemory()` where permitted, falling back to Chromium's `performance.memory`. The browser estimate/JS heap is not GPU VRAM; unsupported browsers show `N/A`.
- The current model remains FP32. Alternative quantized exports are not enabled because model/runtime compatibility and mask parity have not been verified in this app. A smaller file alone is not proof of faster or equivalent browser segmentation.
- WebGPU is preferred when supported. WASM is the compatibility fallback and can be substantially slower, especially on mobile or older hardware.
- Actual inference speed depends on the device, browser, GPU driver, thermal state and execution provider. No fixed FPS guarantee is made. Use the live metrics on each target device; they are runtime measurements, not pre-deployment benchmark claims.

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
