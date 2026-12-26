# VISION AI

A browser-first computer-vision workspace built with React, TypeScript, Vite, Supabase, RF-DETR Seg Nano and optional NVIDIA vision analysis.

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
- Optional NVIDIA Nemotron 3.5 Super VL image analysis on a user-requested still frame
- NVIDIA requests pass through an authenticated Vercel serverless function; the API key stays server-side

## Architecture

- **Web app:** React + TypeScript + Vite on Vercel
- **Auth and metadata:** Supabase with workspace-scoped RLS
- **Live segmentation:** RF-DETR Seg Nano ONNX in the browser using `yolo-onnx-web`
- **Optional visual second opinion:** NVIDIA Nemotron 3.5 Super VL through the NVIDIA hosted API
- **API-key protection:** Vercel serverless function at `/api/nvidia-vision`

The camera stream and continuous segmentation stay in the browser. Only detection metadata and simplified contours are stored in Supabase. When the user explicitly presses **Analyze with NVIDIA**, the app sends one resized JPEG still frame (maximum 640 × 360) to the authenticated server-side proxy, which forwards it to NVIDIA. The NVIDIA response is advisory and is not stored as a verified detection event.

**Important model distinction:** Nemotron 3.5 Super VL is a vision-language model that returns text analysis. It does not return segmentation masks or contour coordinates, and it does not accelerate the live RF-DETR loop. RF-DETR remains responsible for the visible shape-following outlines. A future true open-vocabulary mask detector requires a supported hosted Mask Grounding DINO deployment or a GPU-backed self-hosted service. The old hosted NV-Grounding-DINO endpoint is marked deprecated, so VISION AI does not depend on it.

## NVIDIA API setup

1. Create an API key at https://build.nvidia.com/settings/api-keys.
2. In Vercel, open the **vision-ai** project → **Settings** → **Environment Variables**.
3. Add `NVIDIA_API_KEY` for Production, Preview and Development. Paste the secret directly into Vercel; do not send it in chat, commit it, or prefix it with `VITE_`.
4. Redeploy the project so the serverless function receives the new variable.
5. Sign in, start the camera, and use **Analyze with NVIDIA** to send a one-time still frame.

The app continues to run local segmentation and sound alerts without an NVIDIA key. NVIDIA usage is subject to your account's model availability, quota, and applicable API/model terms.

## Local setup

1. Use Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Set `NVIDIA_API_KEY` only in a trusted server environment. Never expose it through a Vite variable.
5. Run `npm install` and `npm run dev` for local browser segmentation and sound testing.
6. Use `vercel dev` to test the `/api/nvidia-vision` serverless function locally with the required environment variables.
7. Run `npm run typecheck` and `npm run build`.

## Privacy and limitations

- Camera access is explicit and can be stopped at any time.
- Live RF-DETR inference runs on the device; browser frames are not continuously uploaded.
- NVIDIA analysis uploads one resized still frame only after the user presses the analysis button.
- The COCO-trained RF-DETR model recognizes a fixed set of categories, not every object in the world.
- NVIDIA's visual response can be wrong; it is a second opinion, not a verified detector output.
- Detection sound is generated locally by the browser and is off by default.
- Only the Supabase publishable key belongs in browser code. Never expose a Supabase secret/service-role key or the NVIDIA API key.

## Open-source components

See [docs/OPEN_SOURCE.md](docs/OPEN_SOURCE.md) for upstream repositories, licenses and model notes. ByteTrack is evaluated as a future tracking layer for stable object IDs; it does not make the segmentation model itself run faster.
