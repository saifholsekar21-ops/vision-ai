# Contributing to VISION AI

Thanks for considering a contribution.

## Before opening an issue

- Search existing issues and discussions.
- Include reproduction steps, expected behavior and actual behavior.
- Never include API keys, OAuth secrets, database URLs, private images or personal data.

## Development

- Use Node.js 20 or newer.
- Run `npm install`, `npm run typecheck` and `npm run build` for the web app.
- In `server/`, run `npm install` and `npm test`.
- Keep browser-local camera processing separate from hosted API processing.
- Do not add secrets to source control or Vite-exposed environment variables.

## Pull requests

- Explain the user-visible change and the reason for it.
- Include tests for changed behavior.
- Document API changes and update examples.
- Preserve third-party licenses and add attribution when introducing assets or model weights.
- Do not claim inference parity without testing against the pinned model and reference outputs.

By submitting a contribution, you agree that it may be distributed under the repository's MIT license for original project code. Third-party assets retain their respective licenses.
