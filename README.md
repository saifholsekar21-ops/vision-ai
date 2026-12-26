# VISION AI

VISION AI combines private, browser-local computer vision with a separate developer API platform.

## Application capabilities

- Live instance segmentation using RF-DETR Seg Nano ONNX.
- WebGPU-preferred inference with WASM fallback.
- Adaptive browser inference scheduling and live performance telemetry.
- Camera capture and segmentation remain local to the browser.
- Neon Managed Better Auth sign-in (email/password and GitHub OAuth).
- Developer dashboard for API key creation, listing, revocation and request usage.
- Separate Node.js API service deployed on Render.
- Neon PostgreSQL stores API key hashes, metadata, rate-limit buckets and request logs.

## Architecture

- **Web application:** React 19, TypeScript and Vite, deployed on Vercel.
- **Local vision:** RF-DETR Seg Nano ONNX through `yolo-onnx-web`; frames are processed in the browser.
- **Authentication:** Neon Managed Better Auth. The frontend obtains a short-lived JWT for dashboard requests.
- **Application database:** Neon PostgreSQL. API keys are stored as SHA-256 digests, never plaintext.
- **Developer API:** Express service in `server/`, deployed separately from the browser app.
- **Hosted inference:** not yet enabled. The API service currently validates credentials and exposes a model catalogue, while `POST /v1/inference` returns an explicit 501 until server-side RF-DETR inference is ported and parity-tested.

## API key security

- Keys use a high-entropy random secret with the `vai_` prefix.
- Plaintext is returned only in the create response and displayed once in the dashboard.
- Neon stores only the SHA-256 hash, a short display prefix and metadata.
- Key lookup is hash-based; revoked keys are rejected.
- Each key belongs to the authenticated Neon user. Project ownership tables are present for a future project-scoped key workflow.
- A per-key PostgreSQL-backed fixed-window rate limit is enforced.
- API-key requests are recorded with route, method, status and duration.

Keep API keys on trusted servers. Never place them in frontend code, mobile apps, source control or public logs.

## Developer API service

See [server/README.md](server/README.md) for environment variables and endpoint details.

Apply [server/db/schema.sql](server/db/schema.sql) to the target Neon branch before starting the API service.

### Endpoints

- `GET /health` — database-backed health check.
- `GET /dashboard/keys` — list keys for the signed-in user.
- `POST /dashboard/keys` — create a key (plaintext returned once).
- `POST /dashboard/keys/:id/revoke` — revoke an owned key.
- `GET /dashboard/usage` — request totals and recent activity.
- `GET /v1/models` — API-key authenticated model catalogue.
- `POST /v1/inference` — reserved for hosted inference; currently returns 501.

## Local setup

### Web application

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Set `VITE_NEON_AUTH_URL` and `VITE_API_BASE_URL` in `.env.local`.
4. Run `npm run dev`.
5. Run `npm run typecheck` and `npm run build`.

### API service

1. Change to `server/`.
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env` and configure the required values.
4. Apply `db/schema.sql` to your Neon application database.
5. Run `npm start`.

## Privacy and limitations

- The live camera workflow does not upload camera frames or detection metadata.
- Signing in does not activate remote camera processing.
- The local RF-DETR model is approximately 123 MB and is cached by the browser when supported.
- Hosted inference is a separate feature and is not represented as production-ready until server-side model execution, output decoding and parity tests pass.
- API usage metrics reflect requests received by the hosted API service, not browser-local inference.
