# Vercel deployment and cross-device sync

The app is a static Vite site. Vercel hosts the frontend; Supabase Auth and
Postgres provide per-account sync for study progress and words added or edited
by the user. Local browser storage remains enabled as a cache and offline
fallback.

## Configure Supabase

1. Create a Supabase project and open its SQL Editor.
2. Run [`supabase_sync.sql`](./supabase_sync.sql) to create the user-owned sync
   table and row-level security policies.
3. In Supabase Project Settings, copy the project URL and the publishable
   (or legacy anon) key. Never use a `service_role` key in this frontend.
4. In Authentication settings, choose whether email confirmation is required.
   The app shows a confirmation message after sign-up when Supabase requires it.
5. In Authentication URL Configuration, set the Site URL to the Vercel
   production URL and add that URL (plus `http://localhost:5173` for local
   development) to the allowed redirect URLs.

## Deploy to Vercel

Import the project into Vercel from its Git repository, or deploy the workspace
with the Vercel CLI. Use the project root as the root directory and configure:

- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm install`

Add these environment variables in Vercel Project Settings for Production
(and Preview if desired):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

For older Vercel projects, the app also accepts `NEXT_PUBLIC_SUPABASE_ANON_KEY`
or the Vite-prefixed aliases `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_SUPABASE_ANON_KEY`. The Vite config
exposes `NEXT_PUBLIC_*` to the browser because these Supabase public keys are
intended for client-side use; never set a `service_role` key here.

Redeploy after adding or changing environment variables. The Vite app is served
from the site root; no SPA rewrite is needed because it does not use client
routes.

For local development, copy `.env.example` to `.env.local` and fill in the same
two Supabase values. Do not commit `.env.local`.

## Behavior and privacy

Users sign in with email and password. On first sign-in, existing local progress
and custom/edited words are merged into that account. Later, changes sync
automatically, with a manual sync action and a 30-second background refresh.
Progress counters merge by taking the larger count per item; if two devices
practice the same item concurrently, simultaneous increments may not both be
counted. Edits to the same word use the most recent `_editedAt` timestamp.

Row-level security restricts each account to its own record. Signing out clears
that account's local progress and overrides from the browser after syncing, so
they are not accidentally merged into another account. The static study
datasets remain public as part of the site.
