# Hardware ERP

Hardware ERP is an offline-first building-material shop application for Pakistan. It uses React, Vite, TypeScript, Dexie, Workbox, SheetJS and optional Supabase. Monetary entries use integer paisa. Shop dates use Asia/Karachi and display as DD-MM-YYYY.

## Run locally

Use Node.js 24 and npm. From this directory, run:

```sh
npm ci
npm run dev
```

Open **Shop guide** in the sidebar for setup steps, tab-by-tab instructions and keyboard shortcuts.

The first visit opens a separate demo workspace with 25 products, 5 customers, 2 suppliers and 7 days of sample sales. Select **Switch workspace → Open local shop** to start an empty shop. Use **Settings → Shop profile** and **Settings → Security** to set the display details and offline PIN. The PIN gates the app on this browser profile. IndexedDB and exported backups remain readable to someone with access to the operating system account.

Manage the catalog hierarchy under **Units and categories** in **Settings**. The **Payment methods** section controls which methods appear in sales, purchases, standalone payments and expenses. Cash remains available, and historical documents retain their original payment methods.

For install and offline checks use the production build:

```sh
npm run build
npm run preview
```

Open the printed URL, wait for the service worker to control the page, then use **Install app** when the browser offers installation. Keep the same origin and browser profile for offline reopening.

## Bank accounts and Udhar

Add each account under **Bank accounts** in **Settings**. Enter its opening balance if needed. Checkout bank payments require an account. For a partly paid or fully unpaid sale, optionally assign an **Udhar collection bank**. Posting the sale records only the amounts received at checkout.

To collect the remaining amount, open the invoice under **Sales slips** and select **Collect Udhar**, or choose the outstanding invoice in the **Khata and payments** payment form. The receipt uses the bank assigned to that invoice, reduces customer dues and increases that bank's recorded balance. Review each account on **Dashboard**. Existing records without a bank assignment remain in their original ledgers.

## Supabase configuration

1. Apply `supabase/migrations/0001_hardware.sql` in a new Supabase project's SQL Editor or via its migration workflow.
2. Create an email/password user in Supabase Auth. In the SQL Editor grant the owner role to that specific account UUID:

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) ||
     '{"hardware_role":"owner"}'::jsonb
   where id = 'REPLACE-WITH-AUTH-USER-UUID';
   ```

3. Copy `.env.example` to `.env.local`, fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, and restart Vite. Use the client anon or publishable key. Keep server keys out of Vite environment variables.
4. Choose **Switch workspace → Sign in to cloud**. Use the same owner account on each device in this version. Set a separate PIN on each device after the first sign-in.

Workspaces on the same browser use separate databases. The cloud account starts with its own records. Use its category settings to configure the catalog.

## Deploy

For Vercel or Netlify use the Vite preset, `npm run build` and the `dist` output directory. Set the two Vite environment variables at build time for cloud use. The included route rewrites allow direct navigation and reloads. Serve over HTTPS for service workers. Vite preview is for local verification.

## Sync and recovery

Cloud writes commit to Dexie together with a durable ordered batch. The app pushes queued batches at startup, reconnect and every sixty seconds, then pulls by a server-issued revision cursor. Failed batches retain an error and retry with backoff. Synchronization shows queue state and allows immediate retry. The migration applies account-scoped RLS and deduplicates accepted batches by UUID.

Stock movements and party ledger entries are summed to calculate quantities and balances. Independent offline sales merge as separate movements. A disconnected device makes stock decisions using its local inventory, so merged quantities can become negative if devices sell more than the combined stock available.

**Synchronization → Download JSON backup** exports records, pending batches and local database metadata. **Restore file** replaces those records on the current browser after confirmation. Restore into the original workspace and account. The app writes a daily snapshot to `hardware_backups` when an authenticated owner successfully syncs. Browser and operating-system data removal can erase device-only records.

## Verification

```sh
npm run check
npm run build
npm run test:sql
npm run test:transactions
npm run test:browser
```

The browser test suite uses Microsoft Edge. The migration suite uses PGlite and a test Auth schema. Live Supabase credentials are needed to verify actual hosted Auth and cross-device data delivery.

## Current scope

This build includes an owner workspace, catalog and stock, checkout, documents, purchases, parties and ledgers, expenses, cash book, reports, print layouts, JSON backups and a cloud sync foundation. The migration stores typed records in a common account-scoped table. It does not implement the individual named tables in the brief.

Secure staff accounts and role toggles, complete Urdu translation, and the full production acceptance checklist remain open. Hosted Supabase, production deployment, physical printer output, and the specified Lighthouse and large-dataset search targets require external verification.