# Security policy

## Reporting a vulnerability

Do not publish exploitable vulnerabilities, credentials, API keys, personal data or private images in public issues. Use GitHub's private vulnerability reporting for this repository, or contact the repository owner privately.

## Deployment requirements

- Use HTTPS for all public traffic.
- Keep Neon database credentials, OAuth client secrets and API keys on trusted servers.
- Never expose server secrets through `VITE_*` variables.
- Set `APP_ORIGINS` to the exact production and preview origins that require browser access.
- Use a production Neon branch with backups for production data.
- Revoke keys immediately if exposed.
- Keep Node.js and dependencies patched; review dependency audit output before releases.
- Set resource limits and rate limits appropriate to the deployment.
- Do not enable hosted inference on an instance that has not passed cold-start, memory and sustained-load testing.

## Data handling

The browser-local camera mode processes frames on the user's device. The hosted API accepts still images in request bodies; the service does not intentionally persist image bytes. Operators should still review provider logs, backups and network observability settings before accepting sensitive images.
