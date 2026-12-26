# VISION AI API service

Node.js API for authentication-backed API key management, rate limiting, usage records and optional server-side RF-DETR Seg Nano inference.

## Environment

- `PORT`: Render-provided port (default 8080).
- `DATABASE_URL`: Neon PostgreSQL connection string.
- `AUTH_JWKS_URL`: Neon Managed Auth JWKS URL.
- `AUTH_ISSUER`: optional exact JWT issuer constraint.
- `APP_ORIGINS`: comma-separated allowed browser origins. Requests without an Origin header are allowed; browser origins must match this allowlist.
- `API_KEY_RATE_LIMIT_PER_MINUTE`: per-key fixed-window limit, default 60.
- `INFERENCE_ENABLED`: must be explicitly set to `true`; otherwise inference returns 503.
- `RFDETR_MODEL_URL`: optional ONNX URL override.
- `RFDETR_MODEL_SHA256`: expected model digest; default is pinned to the upstream Apache-2.0 model.
- `RFDETR_MODEL_PATH`: optional model cache path. Default is the OS temporary directory.
- `ORT_NUM_THREADS`: CPU inference threads, default 2.

Apply `db/schema.sql` to the Neon application branch first. Never put server secrets in Vite environment variables.

## Endpoints

- `GET /health`: verifies the database connection and reports whether inference is enabled.
- `GET /dashboard/keys`: list keys for the authenticated Neon user.
- `POST /dashboard/keys`: create a key; plaintext is returned once.
- `POST /dashboard/keys/:id/revoke`: revoke an owned key.
- `GET /dashboard/usage`: persisted request totals and recent activity.
- `GET /dashboard/platform`: hosted inference enabled/disabled state.

Expired rate-limit buckets are cleaned every 30 minutes; request logs older than 90 days are pruned.
- `GET /v1/models`: API-key authenticated model catalogue.
- `POST /v1/inference`: API-key authenticated still-image segmentation.

All dashboard routes require a Neon Auth JWT. Public API routes require a `vai_` key. Only SHA-256 digests are stored. Keys are user-scoped.

## Inference request

Send a JPEG, PNG or WebP raw request body (maximum 8 MB) or JSON containing `image_base64`. Optional JSON fields are `threshold` (0.05–0.95, default 0.5) and `max_detections` (1–100, default 100).

The server resizes to 312×312, normalizes RGB with ImageNet mean/std, executes ONNX Runtime on CPU, and returns boxes plus per-instance 78×78 binary masks. The model is downloaded lazily on first inference and verified against a pinned SHA-256 before it is loaded. Images are processed in memory and are not persisted by this service.

## Operational constraints

The model file is about 123 MB. A successful build does not prove the instance has enough memory or CPU to run it. Start with inference disabled; enable it only on a service plan with enough RAM and CPU, then run real-image parity, cold-start, sustained-load and memory tests. The free Render instance is not an appropriate public inference tier. The current worker permits one in-flight inference to limit memory pressure.

## Tests

```bash
npm install
npm test
npm start
```

The service runs unit tests as a pre-start check. Tests cover output tensor contract validation, confidence filtering, top-result selection, boxes and mask encoding; they do not replace end-to-end tests with the real ONNX model.
