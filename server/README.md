# VISION AI API service

This service owns API-key issuance, key verification, revocation, per-key rate limiting and usage records. It is separate from the browser camera app.

## Required environment

- `DATABASE_URL`: Neon PostgreSQL connection string for the VISION AI application schema.
- `AUTH_JWKS_URL`: Neon Managed Auth JWKS endpoint.
- `AUTH_ISSUER`: optional issuer constraint; set only to the exact issuer emitted by the configured Neon Auth deployment.
- `APP_ORIGINS`: comma-separated trusted browser origins.
- `API_KEY_RATE_LIMIT_PER_MINUTE`: default 60.

Apply `db/schema.sql` to the target Neon branch before starting the service.

## Endpoints

- `GET /health`: service and database health.
- `GET /dashboard/keys`: list keys for the authenticated Neon user.
- `POST /dashboard/keys`: create a key; plaintext is returned once.
- `POST /dashboard/keys/:id/revoke`: revoke an owned key.
- `GET /dashboard/usage`: persisted usage summary and recent requests.
- `GET /v1/models`: API-key authenticated model catalogue.
- `POST /v1/inference`: intentionally returns 501 until the server-side RF-DETR runner is integrated and validated.

All dashboard routes require a Neon Auth JWT. Public API routes require a `vai_` key. Only SHA-256 digests are stored. API keys are user-scoped; project-scoped ownership can be added when multi-project support is introduced.

## Important limitation

This first service slice does not claim hosted inference is ready. The RF-DETR ONNX input/output contract and mask post-processing still need to be ported and parity-tested on the server runtime. The request log schema is ready, but successful inference usage accounting should be enabled with that runner.
