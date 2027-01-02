# MongoDB and folder storage

## Local setup

Use Node 22.13 or newer and npm. Install packages with `npm ci --legacy-peer-deps`. Copy `.env.example` to `.env.local` only if the local file does not already exist.

Set `MONGODB_URI` in `.env.local`. Set `MONGODB_DB=chargere` to select the store database explicitly. This takes priority over the URI database. If the variable is empty, include a database name in the URI, for example `mongodb://127.0.0.1:27017/chargere?replicaSet=rs0` for an existing local replica set, or use your Atlas connection string with `/chargere` before the query parameters. Use a user scoped to this database and allow connections from the application host. Transactions for record changes and audit history require Atlas or a replica set. The URI is server-only. Keep it out of Git.

Set `SITE_URL=http://localhost:3000`. Use this exact origin in the browser because uploads and repair forms check the origin.

1. Run `npm run db:init` to create indexes and seed the initial business content. Existing content with the same kind and slug is preserved.
2. Run `npm run admin:create` from a terminal. Enter the owner's email and a unique password of 12–128 characters. Password input is hidden. For noninteractive setup provide ADMIN_EMAIL and ADMIN_PASSWORD to this command only. It creates a new Super Admin and never overwrites an existing account.
3. Optionally run `npm run db:samples` on a test database to add 14 published test listings with individual generated product images. Repeating the command restores missing sample photos and preserves assigned ones. Run `npm run db:clean-samples` to delete tagged samples with no stock tracking. Tracked samples keep their history. Sample images stay in the media library in case other listings use them. Hide those products using the Active switch. Use a separate database for production.
4. Run `npm run dev`. Sign in at http://localhost:3000/admin/login. Add additional staff through Admin users. Set each role and enable Active. A profile change invalidates that user's previous sessions.

Without a connection string the public site shows initial business information with an empty catalogue. Sign-in and repair submission require MongoDB. Previous accounts, records and files are not imported automatically.

## Files and deployment

Public photos go in `PUBLIC_UPLOAD_DIR=./public/uploads` under products, branches, banners or gallery. Use the admin upload controls to register photos in the catalogue. Private repair photos go in `UPLOAD_DIR=./uploads` under repairs. Keep that directory outside public. Paths are relative to the application working directory. JPEG, PNG and WebP inputs are validated and saved as WebP. Only file metadata and references are stored in MongoDB. Public media is served through /api/files/media. Private repair attachments require an authenticated session with repair permissions at /api/files/repairs.

Use a persistent writable volume outside public, for example `UPLOAD_DIR=/var/lib/chargere/uploads`. Restrict access to the application user. All app instances must share both upload locations. Back up both the database and files. Do not expose the folder through a static web server. Git ignores files in the default upload locations.

Run `npm run build` followed by `npm start` on a Node server with the volume mounted. Set SITE_URL to the exact HTTPS origin without a trailing slash. Configure a trusted proxy to strip any incoming x-vercel-forwarded-for and supply the real client IP or apply rate limits at the proxy. Without that header clients share a rate limit. Configure RESEND_API_KEY and MAIL_FROM for password recovery and optional repair confirmations. Test email delivery before launch.

The Vercel environment template is for previews. Vercel Functions cannot persist local uploads. Use a persistent Node host for folder storage. Do not rely on temporary disks for repair images or public media.

## Verification

Run `npm run lint`, `npx tsc --noEmit`, and `npm test`. The integration test launches a temporary MongoDB replica set, Next.js on port 3103 and Chrome. It uses its own database, files and users. The first run downloads a MongoDB binary. Set CHROME_PATH if Chrome is not installed at /usr/bin/google-chrome.

## Staff guide for stock

1. Sign in and open [Inventory](http://localhost:3000/admin/inventory). Find the product by name, SKU or device identifier. Create missing listings in Products first.
2. Choose **Receive stock**. Select the branch or **Shared buffer**. Select an existing option or add one for the particular colour, memory, region, network and condition. Enter one IMEI or serial per phone. Use quantities for accessories.
3. Use **Transfer** to move items from the buffer to Ambalangoda or Matara before reserving or selling. The buffer is counted once across the business. Customers see only unreserved branch quantities when the product page loads.
4. Choose **Reserve** and enter a unique reference. Use that same reference and branch to **Complete pickup** or **Release hold**. For walk-in purchases use **Record sale** with a receipt number. Record each sale here if using a separate till.
5. Use **Customer return** with the original sale or pickup reference at the original branch only after checking the item is fit to resell. Returns become available immediately. Use **Write off** with a reason for damaged or missing available stock.
6. Check movement history if a save is interrupted. If someone else changed stock, refresh and check the new counts before retrying.

The sample listings contain no sellable stock. Use a separate test database for practice. Run `npm test` to exercise both serialized phones and quantity-based accessories without affecting the store.
