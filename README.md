# VISION AI

A browser-first computer-vision workspace built with React, TypeScript, Vite, Supabase and MediaPipe.

## Implemented

- Supabase email/password sign-up and sign-in UI
- Email-confirmation-aware signup response and password-reset email flow
- Persisted sessions, token refresh and PKCE auth flow
- Auth user profile creation through the database trigger
- First-workspace creation and owner membership bootstrap
- Workspace-scoped dashboard counts for camera sources, detection sessions and events
- Tenant isolation enforced by Supabase Row Level Security
- Browser camera capture after explicit user permission
- On-device object detection using MediaPipe Tasks Vision and EfficientDet Lite0
- Bounding boxes, object labels and confidence scores
- Camera source registration and detection session persistence
- Detection event metadata saved to the user's workspace
- GPU inference with CPU fallback

## Not implemented yet

- NVIDIA NIM contextual analysis service
- Rust API service and server-side inference orchestration
- Multi-object identity tracking across frames
- Hand landmarks, gesture recognition, pose and animal-specific workflows
- Detection history UI, exports, alert rules and analytics
- Production email delivery and full end-to-end authentication test

## Architecture

- **Web:** React + TypeScript + Vite on Vercel
- **Auth and data:** Supabase with workspace-scoped RLS
- **Browser inference:** MediaPipe Tasks Vision (Apache-2.0)
- **Future inference service:** Rust API + NVIDIA NIM

Camera frames are processed locally in the browser by MediaPipe. The app persists detection metadata, not raw video frames. The MediaPipe runtime and model are downloaded from their public hosting endpoints when camera analysis starts.

## Local setup

1. Use Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the VISION AI project URL and publishable key.
4. Run `npm install`, then `npm run dev`.
5. Verify with `npm run typecheck` and `npm run build`.

## Supabase Auth configuration

Set the Supabase Auth Site URL to the app's stable URL and add local and Vercel preview origins to the allowed redirect URLs. Configure email confirmation and production SMTP before public launch.

Only the Supabase publishable key belongs in the browser. Never expose a secret or service-role key in Vite variables or client code.

## Open-source components

See [docs/OPEN_SOURCE.md](docs/OPEN_SOURCE.md) for integrated dependencies, upstream repositories, licenses and planned evaluations.

GitHub Actions runs typecheck/build verification; Dependabot checks npm and workflow dependencies weekly.

Supabase project ref: `ogsycdprtelbkdklrrsh`.
