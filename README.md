# Swift Receipt

**Swift Receipt** is a multi-organisation receipt management SaaS platform built with React, Vite, TypeScript, Tailwind CSS, Supabase Auth/Postgres/Edge Functions, Lucide, and jsPDF, deployable directly on Vercel.

Each registered business operates inside its own isolated workspace with independent receipt numbering, settings, staff access, PDF generation, and verified public receipt links. Baiden Cleans is preserved as the platform’s first organisation with its existing logo, business details, staff, and receipt records intact.

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from your Supabase project’s API settings. Never place a `service_role` key in Vite environment variables.
4. Run `npm run dev`.

## Supabase setup & migrations

1. Review and apply the SQL migrations in `supabase/migrations/` in chronological order in the Supabase SQL Editor (or via `supabase db push`), ending with:
   - `supabase/migrations/202612110006_fix_profiles_rls_recursion.sql`
   - `supabase/migrations/202612160001_swift_receipt_platform.sql`
   - `supabase/migrations/202612230001_register_organisation_v2.sql`
2. Applying `202612160001_swift_receipt_platform.sql` preserves any existing Baiden Cleans owner, staff, `business_settings`, receipts, and `BC-YYYY-NNNN` numbering sequence under the first `organisations` record (`slug = 'baiden-cleans'`), while enabling multi-organisation workspaces and platform administration.

## Deploy Supabase Edge Functions

Deploy both server functions:

```bash
supabase functions deploy manage-staff
supabase functions deploy platform-admin
```

Set required Edge Function secrets:

```bash
supabase secrets set APP_URL="https://your-production-domain.vercel.app"
supabase secrets set INITIAL_SUPER_ADMIN_EMAIL="your-super-admin@example.com"
```

## Configure the initial Super Admin

The Super Admin email is never hardcoded in frontend code. Choose either method:

1. **Automatic server-side bootstrap (recommended):**
   - Set `INITIAL_SUPER_ADMIN_EMAIL` in Supabase Edge Function secrets (above).
   - Register or sign in with that verified email address in Swift Receipt; `platform-admin` automatically appoints that account as the primary Super Admin if no primary Super Admin exists yet.
2. **SQL Editor provisioning:**
   - Ensure the user exists in Supabase **Authentication → Users**.
   - Run in the Supabase SQL Editor:
     ```sql
     select public.provision_super_admin('your-super-admin@example.com');
     ```

Once signed in as Super Admin, navigate to `/platform-admin` (or sign in directly to be routed there) to view platform overview metrics, suspend/reactivate organisations, appoint or revoke Platform Admins by registered email, inspect users and analytics, and review immutable activity logs.

## Vercel deployment

1. Import this repository into Vercel (Framework: Vite, Build Command: `npm run build`, Output Directory: `dist`).
2. Configure Environment Variables in Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_APP_URL` (your deployed `https://...` origin for customer receipt links)
3. Add your Vercel domain and `/login`, `/register`, `/accept-invite` to **Supabase Auth → URL Configuration** (`Site URL` and `Redirect URLs`).
4. Deploy (`vercel.json` handles SPA route fallbacks).
