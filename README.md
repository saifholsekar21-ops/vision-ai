# VISION AI

React + TypeScript + Vite frontend connected to the VISION AI Supabase project.

## Implemented

- Supabase email/password sign-up and sign-in
- Email-confirmation-aware signup response
- Password reset email flow
- Persisted sessions, token refresh and PKCE auth flow
- Auth user profile creation through the database trigger
- First-workspace creation and owner membership bootstrap
- Workspace-scoped dashboard counts for sources, detection sessions and events
- Tenant isolation enforced by Supabase Row Level Security

Live webcam capture, object detection, tracking, NVIDIA NIM inference and the Rust API are not implemented in this frontend bootstrap yet.

## Local setup

1. Use Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the VISION AI project URL and publishable key.
4. Run `npm install`, then `npm run dev`.
5. Verify with `npm run typecheck` and `npm run build`.

## Supabase Auth configuration

Set the Supabase Auth Site URL to the deployed frontend origin and add the local and production origins to the allowed redirect URLs. Configure email confirmation and production SMTP before public launch.

Only the Supabase publishable key belongs in the browser. Never expose a secret or service-role key in Vite variables or client code.

Project ref: `ogsycdprtelbkdklrrsh`.
