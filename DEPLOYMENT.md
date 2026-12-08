# Deployment

## Choosing a mode

QueueLess runs in exactly one explicit mode, with no runtime fallback:

- `NEXT_PUBLIC_APP_MODE=demo` uses the seeded demo store and does not contact Supabase.
- `NEXT_PUBLIC_APP_MODE=production` uses Supabase when credentials are present.
- If `NEXT_PUBLIC_APP_MODE` is unset, the app uses production when Supabase credentials are present and demo otherwise.
- If Supabase credentials are missing, the app always runs the labelled demo instead of failing, so preview deployments stay functional.

`NEXT_PUBLIC_*` values are embedded at build time. After changing one in a hosting dashboard, redeploy the project.

## Demo deployment

Demo mode is intended for local evaluation and short-lived previews.

```bash
npm install
cp .env.example .env.local
# NEXT_PUBLIC_APP_MODE=demo
# DEMO_SESSION_SECRET=<long random value>
npm run dev
```

For a production-style Node demo build:

```bash
npm run build
npm start
```

The Node server keeps demo state in `.data/demo-state.json`. Ensure the process can write to that directory. Reset is available from `/demo` and the header switcher.

In local/Node deployments demo state is shared across visitors through `.data/demo-state.json`; on Vercel it is scoped to each browser through a signed cookie overlay. Do not use demo mode for real user data.

### Vercel demo deployment

1. Import the repository into Vercel. The Next.js build settings can stay on their defaults.
2. In **Project Settings -> Environment Variables**, add:
   - `NEXT_PUBLIC_APP_MODE=demo`
   - `DEMO_SESSION_SECRET=<long random value>`
3. Apply both variables to **Production**, **Preview**, and **Development**, then redeploy.

A Vercel deployment without Supabase credentials runs the labelled demo automatically, so the site is immediately usable as a live preview. The mode banner and demo controls make the environment explicit; no real merchant data is implied.

Vercel's deployment filesystem is read-only, so the demo store automatically switches to a signed, compressed cookie overlay when it detects `VERCEL`, unless `DEMO_DATA_DIR` points to a writable path. Cart, orders, assignments, notifications and other demo mutations then survive cold starts and separate serverless instances in that browser. State is scoped per browser (not shared between visitors) and persists until the demo reset is used or the cookie expires after 7 days. For a shared demo across visitors, deploy in production mode with Supabase, or add an external store.

## Production deployment

### 1. Supabase project

Create a Supabase project and apply migrations in order:

```text
supabase/migrations/0001_initial_schema.sql
supabase/migrations/0002_rls_policies.sql
supabase/migrations/0003_rpc_functions.sql
supabase/migrations/0004_realtime.sql
supabase/migrations/0005_snackers_menu.sql
```

Apply all five files before serving traffic: `0003_rpc_functions.sql` checks the per-item window columns added by `0005_snackers_menu.sql`, so checkout will fail if the migration set is incomplete. `0005` is the labelled user-supplied Snackers demo catalog; remove or replace it for a real merchant integration. Review every policy and RPC against your intended onboarding model. The sample roles assume server-created profiles with verified claims.

### 2. Environment

Set these in the hosting environment:

```bash
NEXT_PUBLIC_APP_MODE=production
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

Optional: set a strong demo secret only for demo environments; it is irrelevant in production.

On Vercel, add these under **Project Settings -> Environment Variables** and redeploy. `NEXT_PUBLIC_*` values are embedded during the build, so changing them requires a new deployment. Keep `SUPABASE_SERVICE_ROLE_KEY` server-side only.

Never commit real keys. `.env.example` contains placeholders only.

### 3. Build and run

```bash
npm ci
npm run build
npm start
```

The build uses Webpack due to the Windows/arm64 native Turbopack limitation in this environment. On other platforms the scripts still work with Webpack.

### 4. Authentication and onboarding

The app does not implement public signup or email verification screens. Integrate your own onboarding that creates:

- student profiles,
- vendor owner and staff profiles,
- vendor-owned rider profiles,
- admin profiles,

with correct claim metadata. Production authorization depends on verified claims, so incorrect metadata will block access.

### 5. Realtime

Enable Realtime for the tables in `0004_realtime.sql`. The student tracker falls back to polling if Realtime is unavailable.

## Vercel deployment blocked

If Vercel reports **"Deployment was blocked"** with **"GitHub couldn't verify an account for the commit"**, the commit author email is not linked to a GitHub account. Vercel will not deploy unverified authors.

Configure the repository to use an email verified on GitHub, or the account's GitHub noreply address, before committing:

```bash
git config user.email "<verified-github-email>"
git commit --amend --reset-author --no-edit
git push --force-with-lease
```

Do not use a shared or machine-only email for commits that Vercel must deploy.

## Operational gaps

Before any real deployment, add:

- TLS and domain configuration at the platform layer.
- Secrets management and key rotation.
- Backups and restore testing.
- Rate limiting and abuse controls.
- Error monitoring and audit log export.
- Email/SMS infrastructure if OTP delivery changes.
- Legal review for vendor listings and campus policies.

## Verification status

Production mode has been type-checked and built locally. SQL was smoke-tested with embedded PostgreSQL/PGlite, not a live Supabase project. Treat the first deployment to a disposable Supabase project as a required integration test.
