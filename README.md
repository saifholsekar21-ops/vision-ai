# VISION AI

A browser-first computer-vision workspace built with React, TypeScript, Vite, Supabase and RF-DETR Seg Nano.

## Current capabilities

- Supabase email/password authentication and workspace setup
- Workspace-scoped data access protected by Supabase Row Level Security
- Browser camera capture after explicit permission
- Live instance segmentation with RF-DETR Seg Nano
- Per-object pixel masks and shape-following contours (no bounding-box overlay)
- WebGPU inference with WASM fallback
- Adaptive frame scheduling with a live inference-latency readout; the model is not run in parallel on the same camera stream
- Detection labels, confidence scores, and workspace-scoped event metadata
- Optional detection sound toggle with a short beep when a new object category appears

## Architecture

- **Web app:** React + TypeScript + Vite on Vercel
- **Auth and metadata:** Supabase with workspace-scoped RLS
- **Live segmentation:** RF-DETR Seg Nano ONNX in the browser using `yolo-onnx-web`

The camera stream and continuous segmentation stay in the browser. Camera frames are not uploaded. Only detection metadata and simplified contours are stored in Supabase.

**Important model distinction:** Nemotron 3.5 Super VL is a vision-language model that returns text analysis. It does not return segmentation masks or contour coordinates, and it does not accelerate the live RF-DETR loop. RF-DETR remains responsible for the visible shape-following outlines. A future true open-vocabulary mask detector requires a supported hosted Mask Grounding DINO deployment or a GPU-backed self-hosted service. The old hosted NV-Grounding-DINO endpoint is marked deprecated, so VISION AI does not depend on it.

## Local setup

1. Use Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Run `npm install` and `npm run dev` for local browser segmentation and sound testing.
5. Run `npm run typecheck` and `npm run build`.

## Privacy and limitations

- Camera access is explicit and can be stopped at any time.
- Live RF-DETR inference runs on the device; browser frames are not continuously uploaded.
- The COCO-trained RF-DETR model recognizes a fixed set of categories, not every object in the world.
- Detection sound is generated locally by the browser and is off by default.
- Only the Supabase publishable key belongs in browser code. Never expose a Supabase secret/service-role key.

## Open-source components

See [docs/OPEN_SOURCE.md](docs/OPEN_SOURCE.md) for upstream repositories, licenses and model notes. ByteTrack is evaluated as a future tracking layer for stable object IDs; it does not make the segmentation model itself run faster.
