# Open-source components

VISION AI integrates maintained upstream projects as dependencies instead of bulk-copying repositories into this codebase.

## Integrated

- **MediaPipe Tasks Vision** — `@mediapipe/tasks-vision`, Apache-2.0. Kept as an available dependency/reference; the current Live Vision segmentation component uses RF-DETR Seg Nano instead. Upstream: https://github.com/google-ai-edge/mediapipe

## Planned evaluations

- **TanStack Query** — server-state caching if a richer API layer is added.
- **TanStack Table** — detection event history and filtering.
- **ByteTrack** — object identity continuity across frames; evaluate a browser-compatible implementation before adoption.
- **ByteTrack** — MIT-licensed upstream tracker for stable object IDs across frames; tracking improves continuity, not detector inference speed. Upstream: https://github.com/FoundationVision/ByteTrack.
- **node-moving-things-tracker** — browser/Node JavaScript tracking-by-detection option; evaluate API maintenance and compatibility before adding. Upstream: https://github.com/opendatacam/node-moving-things-tracker.
- **ONNX Runtime Web** — official WebGPU/WASM execution runtime and performance guidance. Upstream: https://github.com/microsoft/onnxruntime.
- **OpenCV.js** — motion analysis only if profiling shows a need beyond the current segmentation pipeline.

## Integration policy

- Prefer maintained upstream packages with explicit licenses and security maintenance.
- Check package and model licenses separately.
- Pin compatible versions and keep third-party notices.
- Do not add dependencies without a feature that uses them.
- Do not upload raw camera frames unless a feature requires it and the user explicitly enables it.


## Instance segmentation

- **Current live engine:** RF-DETR Seg Nano via `yolo-onnx-web`; do not run a second detector in parallel by default. The camera loop now permits inference to start as soon as the previous frame completes, with an 66 ms scheduling floor (the actual FPS remains limited by model latency and device capability).

## Instance segmentation (in progress)

- **RF-DETR Seg Nano** — Apache-2.0 model weights from Roboflow, exported to ONNX for browser inference.
  - Upstream architecture and training/export: https://github.com/roboflow/rf-detr
  - Browser inference and mask/polygon rendering: https://github.com/freefer/yolo-onnx-web (MIT, npm package `yolo-onnx-web`)
  - ONNX model source: https://huggingface.co/imagingforgood/rfdetr-seg-nano-coco-onnx
  - The camera view uses per-instance masks and contours rather than rectangular bounding boxes.
  - The model is trained on COCO categories; it does not recognize every possible object. A later open-vocabulary segmenter is needed for arbitrary user-described objects.
  - The browser downloads a roughly 123 MB model on first use. WebGPU is preferred; WASM is a compatibility fallback and may be slower.


## NVIDIA vision assist (optional)

- **Nemotron 3.5 Super VL 120B A12B** — NVIDIA-hosted vision-language model accessed through the OpenAI-compatible NVIDIA API.
  - Model page and API reference: https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b
  - Used only when a signed-in user explicitly requests a one-frame visual second opinion. It does not run on every camera frame and does not produce pixel masks or contour coordinates.
  - The API key is read only by the Vercel serverless function from `NVIDIA_API_KEY`; it is never sent to the browser.
  - The NVIDIA response is advisory and is not written as a verified detection event. RF-DETR Seg Nano remains responsible for live instance masks and contours.
  - Review the current model/API terms and availability before production use.
