# BrillaAgency Real Estate Financial & Transaction Management System

Single-company financial, property, transaction, payment, and official receipt management platform built exclusively for **BrillaAgency**.

## Technology Stack

- **Frontend:** React 18, Vite, JavaScript, Tailwind CSS, Lucide React, Recharts, jsPDF, SheetJS (`xlsx`)
- **Backend:** Supabase PostgreSQL, Supabase Authentication, Supabase Storage, Supabase Edge Functions (`manage-staff`)
- **Deployment:** Vercel (SPA routing configured in `vercel.json`)

## Environment Variables

Configure in `.env.local` for local development and in **Vercel → Project Settings → Environment Variables** for production:

- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — Supabase browser-safe anon/publishable key (never use `service_role` in frontend)
- `VITE_APP_URL` — Production app URL (e.g. `https://your-domain.vercel.app`) for invitation & password reset redirects

Supabase Edge Function secret:
- `APP_URL` — Production app URL used by `manage-staff` for email invite & password recovery links

## Owner Account Provisioning

Public registration is disabled. Provision the initial **OWNER** securely from Supabase:

1. Create the Owner user in **Supabase Dashboard → Authentication → Users** (with email confirmed).
2. Run in **Supabase SQL Editor**:
   ```sql
   select public.provision_owner('owner@brillaagency.com', 'Owner Full Name', '+233 ...');
   ```
3. Sign in at `/login`, then use **Staff** to invite or create `ADMIN` and `STAFF` accounts.

## Database Migrations

Applied sequentially via `supabase db push`:
1. `supabase/migrations/202612240001_drop_legacy_schema.sql`
2. `supabase/migrations/202612240002_brillaagency_schema.sql`
3. `supabase/migrations/202612240003_brillaagency_rls_and_functions.sql`
