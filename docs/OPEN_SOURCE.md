# Open-source components

VISION AI integrates focused upstream packages rather than bulk-copying repositories.

## Integrated

- **React 19 / TypeScript / Vite** — application UI and build tooling.
- **Supabase JS** — email/password authentication, workspace metadata and event persistence. Workspace access is protected by database Row Level Security.
- **yolo-onnx-web** — browser ONNX inference and segmentation rendering helpers. Upstream: https://github.com/freefer/yolo-onnx-web (MIT).
- **ONNX Runtime Web** — WebGPU and WASM inference runtime, loaded by the segmentation package. Upstream: https://github.com/microsoft/onnxruntime.
- **RF-DETR Seg Nano ONNX** — COCO-trained segmentation model. Model source: https://huggingface.co/imagingforgood/rfdetr-seg-nano-coco-onnx. Review the model repository's Apache-2.0 license and model card before redistributing weights.

## Planned evaluations

- **ByteTrack** — stable object tracking IDs across frames; tracking-by-detection can add CPU work and should be benchmarked before integration. Upstream: https://github.com/FoundationVision/ByteTrack.
- **TanStack Query** — server-state caching if a richer API layer is added.
- **TanStack Table** — detection event history and filtering.
- **OpenCV.js** — motion analysis only if profiling shows a need beyond the current segmentation pipeline.

## Performance and integration policy

- Keep one segmentation model active per camera stream by default. Loading redundant detectors can compete for GPU memory and reduce throughput.
- Show the camera preview before model download and initialization complete.
- Cache the model in browser storage when supported; the first download is still large (approximately 123 MB).
- Prefer WebGPU when supported and retain WASM as a compatibility fallback.
- Measure inference latency on representative devices before claiming an FPS improvement.
- Prefer maintained upstream packages with explicit licenses and security maintenance.
- Check package and model licenses separately.
- Do not add dependencies without a feature that uses them.
- Do not upload raw camera frames unless a feature requires it and the user explicitly enables it.

## Instance segmentation details

- **Current live engine:** RF-DETR Seg Nano via `yolo-onnx-web`.
- Input size: 312×312; the model is optimized for a small set of COCO classes rather than open-vocabulary recognition.
- The camera view uses per-instance masks and contours rather than rectangular bounding boxes.
- A future open-vocabulary segmenter would be a separate model choice and must be evaluated for latency, memory, browser support and licensing before adoption.


## Application architecture

VISION AI is a standalone browser-only app. It has no Supabase SDK, authentication, database, backend API, telemetry or cloud persistence. Inference and session statistics stay in the browser.
