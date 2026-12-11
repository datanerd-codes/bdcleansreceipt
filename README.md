# Baiden Cleans Receipt Management

Private receipt manager for the Baiden Cleans owner and staff, built with React, Vite, TypeScript, Supabase Auth/Postgres, Lucide, and jsPDF. There is no public signup or payment gateway.

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the existing Supabase project's API settings. These are the public project URL and anon/publishable key; never use a service-role key in this app.
4. Run `npm run dev` to start Vite.

Without Supabase variables, the login page explains setup and the app does not simulate successful writes.

## Supabase setup

Inspect the existing project's schema and policies before applying the migration. The workspace had no Supabase project reference, URL, schema, or existing code, so no project has been created or altered. Review `supabase/migrations/202612110001_initial.sql`, then apply it to the intended existing project in the Supabase SQL editor (or use the Supabase CLI linked to that project). The migration creates the minimum tables, a non-recycling database sequence for receipt numbers, owner-only RLS, amount constraints, and a narrowly scoped public receipt RPC. Confirm the target schema does not already contain conflicting objects first.

### Staff management

Apply `supabase/migrations/202612110004_team_staff.sql` to the existing project after the earlier migrations. This extends `public.profiles` and `public.receipts` in place, preserves receipt history, and enables active staff to use the same receipt workspace while keeping Team & Staff and Settings owner-only. Staff invitations are created by the `manage-staff` Supabase Edge Function; the service-role key is only read inside the server function and must never be added to Vite variables.

Deploy the function with `supabase functions deploy manage-staff`, then set the function secret `APP_URL` to the deployed app origin (for example `https://receipts.baidencleans.com`). Supabase Auth → URL Configuration must allow that origin and the `/accept-invite` redirect URL. The function uses Supabase's server-provided `SUPABASE_SERVICE_ROLE_KEY`. Staff receive an invitation email, choose their password on `/accept-invite`, and then sign in through the existing login page. Deactivation and removal update the profile status (RLS checks it on every request) and ban the Auth account; removal is soft so creator attribution remains on historical receipts.

### Provision the owner (admin only)

1. In Supabase Authentication, create the owner's user with email/password. Keep public signups disabled in the Auth settings.
2. Copy the new Auth user's UUID. In the Supabase SQL editor, run the two documented insert statements at the bottom of the migration with that UUID and the owner's actual email.
3. Sign in at `/login`. There is deliberately no registration UI. Only the first profile with the `owner` role can be inserted due to the singleton owner index; do not add other owner profiles.
4. Password recovery uses Supabase's reset email. Configure the production and local redirect URLs in Supabase Auth URL configuration.

### Business details

Defaults are the contact details displayed on Baiden Cleans' public contact page: +233 25 603 7333, contact@baidencleans.com, Father Odai Kwabina Street, Accra, Ghana, and www.baidencleans.com. Review these in Settings before issuing receipts. The current official icon and white wordmark are stored locally in `public/brand/`; Settings can point to another hosted logo if the owner supplies one. See [BAIDEN_CLEANS_BRAND_GUIDE.md](./BAIDEN_CLEANS_BRAND_GUIDE.md) for sources, colors, typography, and usage notes. Verify contact details with the owner before customer-facing use.

## Public receipt links and access

Receipts are private by default. In receipt details, enable a customer link before sharing it; revoke access there any time. Existing tokens are reused, and the database default creates unpredictable tokens. Customer links use `/r/<token>` and the `get_public_receipt` RPC returns only one enabled receipt's printable fields without granting table access. The owner can share the public link through WhatsApp or share a prepared PDF through the device share sheet. WhatsApp opens a prefilled message and does not send it automatically; if file sharing is unavailable, the PDF downloads and must be attached manually.

## Vercel deployment

1. Push this repository to your Git provider and import it into Vercel. Framework preset: Vite; build command: `npm run build`; output directory: `dist`.
2. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_APP_URL=https://receipts.baidencleans.com` under Vercel Project Settings → Environment Variables for Production. Set `VITE_APP_URL` to the Preview URL separately if you want working preview links.
3. Apply the pending SQL migrations to the existing Supabase project, including `202612110002_owner_table_grants.sql` and `202612110003_public_receipt_bundle.sql`, if they are not already applied. Add the deployed domain to Supabase Auth's Site URL and Redirect URLs. Deploy. `vercel.json` rewrites client routes to `index.html`.

## Data and product notes

- Receipt numbers are generated by a PostgreSQL sequence in a before-insert trigger, so concurrent creates cannot duplicate numbers and deleted numbers are not reused.
- Payment status and outstanding amount are generated at database level; overpayment is rejected.
- There is no silent receipt edit interface; the issued receipt stays immutable in this UI. Database updates exist for public-link revocation. Corrections require an owner-controlled database correction workflow and should preserve an audit trail.
- The app requires network access to Supabase for authentication and persistence. PDF generation happens in the browser.
# bdcleansreceipt
