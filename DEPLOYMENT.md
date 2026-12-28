# Store setup

## Environment

Use Node 22. Copy `.env.example` to `.env.local`. Set SITE_URL to the exact public origin without a trailing slash, including the port for development. Use the same hostname when opening the site. Put the project URL, publishable (or legacy anon) key and service role secret in their respective variables. NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are public. Keep SUPABASE_SERVICE_ROLE_KEY and email credentials server-only. Server processes can override the public pair with SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for local testing. Never commit the local file. Restart or rebuild after changing the URL because image configuration uses it at build time.

Install with `npm ci --legacy-peer-deps` (the starter uses ESLint 10 with plugins declaring older peers). Start development with `npm run dev`. Without URL and publishable key the app renders the supplied business information from lib/initial.json, with empty catalogues and disabled login and forms. This is only for reviewing the design.

## Supabase

1. Use a new Supabase project. In SQL Editor run supabase/migrations/202612280001_store.sql once, then supabase/seed.sql. The seed skips existing slugs. Do not load the test fixtures into production. The migration creates media (public) and repairs (private) buckets. Only WebP files from server uploads are accepted. Leave public signup disabled. Review all existing grants and policies if using a shared project.
2. Configure Authentication Site URL and allow the exact SITE_URL/api/auth callback. Set SMTP and test the password recovery email on the same browser that requested it. Create a confirmed user under Authentication → Users with a random password delivered securely. Copy the UUID, then run this statement after substituting the real ID and display name.

```sql
insert into public.profiles(id,name,role,active)
values ('REPLACE_WITH_AUTH_USER_UUID'::uuid,'Store owner','Super Admin',true);
```

3. Log in at /admin. Provision other users in Supabase Auth first, then grant roles in Admin users. Keep a recovery administrator. Staff permissions are products (includes inventory, brands and galleries), content (includes categories and branches), repairs, media and logs. Assign logs to staff needing history. Admin covers all except account administration. Disable a profile to revoke store access. Revoke Auth sessions separately if necessary.
4. Use Website settings → footer for the main WhatsApp number and Branches for branch numbers. Without a WhatsApp override, links use the published branch phone. **Confirm that these numbers accept WhatsApp before launch.** Confirm Ambalangoda’s address and hours before clearing the confirmation checkbox. Enter map links or verified coordinates, hours and actual branch photos.
5. Publish categories before linking products. Upload public images to Media library, select a main image in the product editor and use Product gallery for ordered extra images. Never upload customer photos to Media library. Products require Active to appear. Feature them separately. Leave price visibility off for enquiries. Stock quantity is optional, the low stock indicator starts at three, and displayed availability is manually managed. Archive by clearing Active. Delete referenced assets only after removing references. Inspect Storage if a cleanup error occurs.
6. Keep system slugs hero, repairs, final, footer, contact and about. SEO entries use the route segment as slug, home for the root. Review all policy placeholders, replace with owner-approved wording and establish retention and deletion procedures for customer data before enabling public submissions. Verify delivery terms, product photos, pricing, warranties and stock. The generated hero and category graphics are illustrative.
7. Optional email receipts use RESEND_API_KEY and a verified MAIL_FROM. Only a reference is emailed when a customer supplies an address. Without those variables the form provides an on-screen receipt only. Staff follow up manually via the preferred method.

## Vercel

Import the Next.js repository, set Node 22, use the install command above and `npm run build`. Configure environment variables separately for preview and production, each with a stable origin and isolated Supabase project. Use HTTPS. Never share the production service role with preview deployments. Deploy, then verify the callback allowlist, optimized images and forms on the actual hostname. The public endpoint relies on Vercel's trusted x-vercel-forwarded-for header and falls back to a shared five attempts per hour locally. On another host, strip incoming headers and inject the real client IP from a trusted proxy. Configure edge rate limits, backups, alerts, access reviews and cleanup of expired limits and orphan files.

## Release checks

- Run `npm run lint`, `npx tsc --noEmit`, `node tests/database.mjs` and `npm run build`. The database suite uses embedded PostgreSQL with simulated Auth and Storage schemas.
- Run `npm run start` and `node tests/browser.mjs` with Google Chrome installed. TEST_URL overrides the default http://127.0.0.1:3000.
- For integration testing use a **disposable local** Supabase stack with the migration and seed, a locally configured Next server, and both URLs on 127.0.0.1. Run `node --env-file=.env.local tests/integration.mjs`. This creates and cleans up a test user, product, media and repair. Audit and throttle rows remain. Do not point at customer data.
- Verify denied anonymous and Staff access, reset email, staff assignment, public search, all filters, publishing, image ordering, deletion guards, signed photo expiry, actual email delivery, throttling, WhatsApp recipients and map destinations. Confirm no private data appears in public responses. Verify uptime and error reporting before publishing the domain.

For a disposable local integration run from the repository root with Docker running, use `npx --yes supabase@3.8.0 start -x studio,logflare,vector,edge-runtime,realtime,imgproxy,postgres-meta,supavisor`, then `bash tests/local.sh`. The script reads the local credentials in memory and runs Next dev on port 3103. Stop the stack with `npx --yes supabase@3.8.0 stop`. This repository uses the CLI 3 JSONC configuration format.
