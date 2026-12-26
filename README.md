# VISION AI

VISION AI is an open-source computer-vision application with two distinct execution modes:

1. **Private browser-local vision:** live camera segmentation runs on the user's device. Camera frames are not uploaded.
2. **Developer inference API:** an authenticated API accepts still images and runs RF-DETR Seg Nano on a separate server when hosted inference is enabled.

## Current status

- Browser-local camera segmentation: implemented.
- Neon Managed Better Auth (email/password and GitHub OAuth): integrated; verify provider credentials and callback configuration in your own deployment.
- Developer dashboard and API key lifecycle: implemented.
- Neon PostgreSQL usage records and per-key rate limiting: implemented.
- Render API service: deployed.
- Server-side RF-DETR ONNX runner: implemented behind the `INFERENCE_ENABLED` deployment flag.
- Production inference parity, load, and memory testing: still required before a public hosted-inference launch.

API request logs are retained for 90 days and expired rate-limit buckets are periodically cleaned up. The hosted model is 122,833,543 bytes. The service downloads it on first inference, verifies its SHA-256 digest, and caches it in the instance's temporary directory. Temporary files can be lost when a host restarts. A production deployment needs suitable memory/CPU or GPU capacity and a persistent model cache. Do not enable hosted inference on an undersized instance.

## Architecture

- **Web app:** React 19, TypeScript, Vite, deployed on Vercel.
- **Local inference:** RF-DETR Seg Nano ONNX through `yolo-onnx-web`, using WebGPU where available and WASM fallback.
- **Authentication:** Neon Managed Better Auth.
- **Database:** Neon PostgreSQL. API keys are stored as SHA-256 hashes only.
- **API:** Node.js 20+, Express, ONNX Runtime Node and Sharp, deployed separately on Render.
- **Model:** RF-DETR Seg Nano COCO ONNX. The model is Apache-2.0; see `THIRD_PARTY_NOTICES.md`.

## Hosted API

Base URL: configure `VITE_API_BASE_URL` to your API service.

All API-key requests use:

```http
Authorization: Bearer vai_your_api_key
```

### List models

```bash
curl https://YOUR_API_HOST/v1/models \
  -H "Authorization: Bearer $VISION_AI_API_KEY"
```

### Run segmentation

Send a JPEG, PNG or WebP as the raw request body (maximum 8 MB):

```bash
curl https://YOUR_API_HOST/v1/inference \
  -H "Authorization: Bearer $VISION_AI_API_KEY" \
  -H "Content-Type: image/jpeg" \
  --data-binary @image.jpg
```

Or send JSON with a base64-encoded image:

```json
{
  "image_base64": "BASE64_ENCODED_IMAGE",
  "threshold": 0.5,
  "max_detections": 100
}
```

The response contains:
- `data[].class_id`, `label`, and `score`
- `bbox_xyxy`: pixel coordinates in the original image
- `mask`: 78×78 binary mask encoded as base64 `uint8` values (0 or 1)
- `usage.inference_ms` and `usage.detections`

The endpoint processes still images, not live camera streams. It does not store the uploaded image. Do not send sensitive images unless your deployment's privacy and retention policy permits it.

### API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Database-backed service health |
| GET | `/dashboard/keys` | List the signed-in user's API keys |
| POST | `/dashboard/keys` | Create an API key; plaintext returned once |
| POST | `/dashboard/keys/:id/revoke` | Revoke an owned key |
| GET | `/dashboard/usage` | Request counts and recent activity |
| GET | `/dashboard/platform` | Hosted inference configuration status |
| GET | `/v1/models` | API-key authenticated model catalogue |
| POST | `/v1/inference` | API-key authenticated image segmentation |

## Configuration

### Web app

Copy `.env.example` to `.env.local`:

- `VITE_NEON_AUTH_URL`: Neon Managed Auth endpoint.
- `VITE_API_BASE_URL`: hosted API base URL.

### API service

Copy `server/.env.example` to `server/.env`:

- `DATABASE_URL`: Neon application database connection string.
- `AUTH_JWKS_URL`: Neon Auth JWKS endpoint.
- `AUTH_ISSUER`: optional exact issuer constraint.
- `APP_ORIGINS`: comma-separated allowed browser origins; configure explicitly.
- `API_KEY_RATE_LIMIT_PER_MINUTE`: per-key request limit.
- `INFERENCE_ENABLED`: set to `true` only after the service has enough memory/CPU and the model integration has passed validation.
- `RFDETR_MODEL_URL` and `RFDETR_MODEL_SHA256`: optional model URL and pinned SHA-256.
- `ORT_NUM_THREADS`: CPU inference thread count (default 2).

Apply `server/db/schema.sql` to the Neon application branch before starting the API.

## Local development

Web app:

```bash
npm install
npm run typecheck
npm run build
npm run dev
```

API service:

```bash
cd server
npm install
npm test
npm start
```

The API service runs its unit tests before starting.

## Security

- Never put API keys or database credentials in Vite environment variables, frontend code, or Git.
- API keys are random secrets; only SHA-256 hashes are stored.
- Revoke any key that was exposed in a chat, issue, screenshot, log, or commit.
- Use HTTPS, explicit CORS origins, a production Neon branch, backups, and a deployment with enough resources.
- Review `SECURITY.md` before deploying publicly.

## License

The original VISION AI application code is MIT licensed. Third-party packages and model weights retain their own licenses; see `THIRD_PARTY_NOTICES.md`.
