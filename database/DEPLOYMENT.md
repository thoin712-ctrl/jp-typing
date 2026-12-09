# Vercel deployment and cross-device sync

The app is a static Vite site. Vercel hosts the frontend; Supabase Auth and
Postgres provide the shared vocabulary database and per-account study progress.
Vocabulary is read and edited directly in Supabase; preferences, playlists, and
study progress use local browser storage.

## Configure Supabase

1. Create a Supabase project and open its SQL Editor.
2. Run [`supabase_sync.sql`](./supabase_sync.sql). This creates the shared
   `kotoba_vocabulary` table, the per-account progress table, row-level
   security policies, and the Realtime publication entry.
3. In Supabase Project Settings, copy the project URL and the publishable
   (or legacy anon) key. Never use a `service_role` key in this frontend.
4. Import the app's complete vocabulary, Kanji, grammar, phrase, and JMdict
   datasets from the project root. In PowerShell, set the URL and service-role
   key only in the current shell, then run:

   ```powershell
   $env:SUPABASE_URL = "https://<project-ref>.supabase.co"
   $env:SUPABASE_SERVICE_ROLE_KEY = "<your-service-role-key>"
   npm run seed:supabase
   Remove-Item Env:\SUPABASE_URL
   Remove-Item Env:\SUPABASE_SERVICE_ROLE_KEY
   ```

   The importer defaults to inserting new IDs without overwriting existing
   edits. Add `-- --replace-existing` to intentionally replace existing rows
   from the source snapshots. Never put the service-role key in `.env`,
   Vercel, frontend code, or a committed file.
5. In Supabase Project Settings, add the project URL and publishable key as
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in
   Vercel.
6. In Authentication settings, choose whether email confirmation is required.
   The app shows a confirmation message after sign-up when Supabase requires it.
7. In Authentication URL Configuration, set the Site URL to the Vercel
   production URL and add that URL (plus `http://localhost:5173` for local
   development) to the allowed redirect URLs.

## Vercel build configuration

Use the project root as the root directory and configure:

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

The Vite app is served from the site root; no SPA rewrite is needed because it
does not use client routes.

For local development, copy `.env.example` to `.env.local` and fill in the same
two Supabase values. Do not commit `.env.local`.

## Behavior and privacy

Anyone can read the shared vocabulary table. Signed-in users can add and edit
shared records directly; changes are visible to other users through Supabase
Realtime. There is no client-side delete permission. The app does not load
bundled vocabulary if Supabase is missing or unreachable.
No level is selected on startup, so vocabulary is not queried until a level is
chosen. The app then loads only selected levels; saved practice lists load their
words by ID only when replayed.

Users sign in with email and password to edit the shared database and sync
their own progress between devices. Existing per-account word overrides are
migrated into the shared table on the user's next sign-in. Progress counters
merge by taking the larger count per item; if two devices practice the same
item concurrently, simultaneous increments may not both be counted. Signing
out clears local progress and account state; shared vocabulary remains public.

Git is connected to Vercel for automatic deployment. Push commits to the
connected repository; do not run a manual Vercel deployment.
