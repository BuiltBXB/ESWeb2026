# Velour

Verified companion directory for Brisbane and the Gold Coast: independents and agencies,
a verified Client Passport, and a two-way request board.

Built with Next.js (App Router), Supabase (Postgres, Auth, Storage) and Tailwind.

## What's here

- `supabase/migrations/` - the database: tables, privacy rules (row-level security),
  the 5-a-day interest limit, admin review functions, private storage buckets.
- `supabase/tests/rls.test.mjs` - 50 checks that run the real migration on an in-memory
  Postgres and test the privacy rules as each kind of user. Run with `npm run test:db`.
- `src/app/` - pages: home, profiles, agencies, sign-in, Client Passport (with ID upload),
  advertiser sign-up, client requests, companion request board, private chat, companion
  dashboard, agency dashboard, admin moderation and reports. Safety, terms and privacy pages
  are placeholders until legal wording is ready.
- `src/lib/data.ts` - all data loading. With no Supabase keys set, the site runs in
  preview mode with sample profiles.

## Setting up Supabase

1. Create a project at supabase.com (region: Sydney).
2. In the project's SQL Editor, run each file in `supabase/migrations/` in name order
   (000000 init, 000100 storage, 000200 column privacy, 000300 chat tools).
3. In Database > Extensions, turn on `pg_cron`, then schedule the daily clean-up:
   `select cron.schedule('purge', '0 3 * * *', 'select public.purge_expired_conversations()');`
4. Copy `.env.example` to `.env.local` (for local runs) or into your host's environment
   settings, and fill in the three values from Project Settings > API.
5. Sign up on the site, then make yourself admin in the SQL Editor:
   `update public.accounts set role = 'admin', id_status = 'approved' where id = '<your user id>';`

## Running locally

```bash
npm install
npm run dev        # http://localhost:3000
npm run test:db    # privacy rule checks
```
