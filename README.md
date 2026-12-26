# VISION AI

A browser-first computer-vision workspace built with React, TypeScript, Vite, Supabase and RF-DETR Seg Nano.

## Current capabilities

- Supabase email/password authentication, workspace setup and password recovery
- Workspace-scoped data access protected by Supabase Row Level Security
- Camera preview appears as soon as browser permission is granted; model loading happens after the preview starts
- Live instance segmentation with RF-DETR Seg Nano
- Per-object pixel masks and shape-following contours without rectangular bounding-box overlays
- WebGPU-preferred inference with WASM fallback
- Lower-resolution camera capture to reduce preview and mask-rendering overhead
- Segmentation model cached by the browser after its first download
- Adaptive frame scheduling with inference-latency reporting and no parallel inference on the same stream
- Detection labels, confidence scores, and workspace-scoped event metadata
- Optional locally generated detection sound, off by default

## Architecture

- **Web app:** React + TypeScript + Vite on Vercel
- **Auth and metadata:** Supabase with workspace-scoped RLS
- **Live segmentation:** RF-DETR Seg Nano ONNX in the browser using `yolo-onnx-web`

The camera stream and continuous segmentation stay in the browser. Camera frames are not uploaded. Only detection metadata and simplified contours are stored in Supabase.

## Local setup

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the Supabase project URL and publishable key.
4. Run `npm install`.
5. Run `npm run dev` and open the local Vite URL.
6. Run `npm run typecheck` and `npm run build` before submitting changes.

## Camera performance notes

- The camera preview starts before the segmentation model is downloaded or initialized.
- The first model download is approximately 123 MB. The app stores a copy in browser Cache Storage when available, and subsequent starts can reuse the cached model.
- The camera requests a 640×480 stream by default (with browser-selected fallbacks), reducing preview and mask-rendering work compared with a 1280×720 stream.
- WebGPU is preferred when supported. WASM is the compatibility fallback and can be substantially slower, especially on mobile or older hardware.
- Actual inference speed depends on the device, browser, GPU driver, thermal state and execution provider. No fixed FPS guarantee is made.

## Privacy and limitations

- Camera access is explicit and can be stopped at any time.
- Live RF-DETR inference runs on the device; camera frames are not continuously uploaded.
- The COCO-trained RF-DETR model recognizes a fixed set of categories, not every object in the world.
- Detection sound is generated locally by the browser and is off by default.
- Only the Supabase publishable key belongs in browser code. Never expose a Supabase secret/service-role key.

## Authentication configuration

In Supabase **Authentication → URL Configuration**, set the Site URL to the production app URL:

`https://vision-ai-alpha-three.vercel.app`

Add these Redirect URLs:

- `https://vision-ai-alpha-three.vercel.app/**`
- `https://vision-ai-git-main-saifholsekar21-1008s-projects.vercel.app/**`
- `https://*-saifholsekar21-1008s-projects.vercel.app/**`
- `http://localhost:5173/**`

The production Site URL and exact production redirect should remain explicit; the wildcard is for Vercel previews. Confirm these values in the Supabase dashboard before treating email confirmation and password recovery as production-tested.

## Open-source components

See [docs/OPEN_SOURCE.md](docs/OPEN_SOURCE.md) for upstream repositories, licenses and model notes. ByteTrack is a possible future tracking layer for stable object IDs; it does not make the segmentation model itself run faster.
