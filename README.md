# The චාජරේ by RamMuthu

Next.js storefront and admin dashboard using MongoDB and local file storage.

Set MONGODB_URI in .env.local, then run these commands with Node.js 22.13 or newer.

```sh
npm ci --legacy-peer-deps
npm run db:init
npm run admin:create
npm run dev
```

Open [the storefront](http://localhost:3000) or [staff login](http://localhost:3000/admin/login). See [deployment and storage setup](DEPLOYMENT.md) for replica set requirements, test data, uploads and hosting.
