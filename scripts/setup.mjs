import { mkdir, copyFile, stat, constants } from "node:fs/promises";
import { join } from "node:path";
import { MongoClient } from "mongodb";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { hashPassword } from "../lib/password.mjs";
import initial from "../lib/initial.json" with { type: "json" };
import examples from "./samples.json" with { type: "json" };

import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
async function prompt(label, secret = false) {
  if (!process.stdin.isTTY)
    throw Error("Provide ADMIN_EMAIL and ADMIN_PASSWORD in the environment.");
  const output = secret
    ? new Writable({
        write(_, encoding, done) {
          done();
        },
      })
    : process.stdout;
  const input = createInterface({
    input: process.stdin,
    output,
    terminal: true,
  });
  process.stdout.write(label);
  try {
    return await input.question("");
  } finally {
    input.close();
    if (secret) process.stdout.write("\n");
  }
}
const uri = process.env.MONGODB_URI?.trim();
if (!uri) throw Error("Set MONGODB_URI in .env.local first.");
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
try {
  const db = client.db(process.env.MONGODB_DB?.trim() || undefined);
  async function createOwner(email, password) {
    await db.collection("profiles").insertOne({
      id: randomUUID(),
      name: "Store owner",
      version: 1,
      email,
      passwordHash: await hashPassword(password),
      role: "Super Admin",
      active: true,
      permissions: [],
      created_at: new Date().toISOString(),
    });
    console.log("Created admin account.");
  }
  const mode = process.argv[2];
  if (mode === "init") {
    const info = await db.command({ hello: 1 });
    if (!info.setName && info.msg !== "isdbgrid")
      throw Error("Use MongoDB Atlas or a replica set for transactions.");
    for (const table of [
      "units",
      "movements",
      "profiles",
      "content",
      "products",
      "product_images",
      "brands",
      "media",
      "repairs",
      "logs",
      "sessions",
      "limits",
    ]) {
      await db.collection(table).createIndex({ id: 1 }, { unique: true });
    }
    await db.collection("units").createIndex({ serial: 1 }, { unique: true });
    await db
      .collection("units")
      .createIndex({ product: 1, variant: 1, location: 1, status: 1 });
    await db
      .collection("movements")
      .createIndex({ product: 1, created_at: -1 });
    await db.collection("movements").createIndex({ serials: 1 });
    for (const [table, field] of [
      ["profiles", "email"],
      ["products", "slug"],
      ["brands", "name"],
      ["media", "path"],
    ])
      await db.collection(table).createIndex({ [field]: 1 }, { unique: true });
    await db
      .collection("products")
      .createIndex(
        { sku: 1 },
        { unique: true, partialFilterExpression: { sku: { $type: "string" } } },
      );
    await db.collection("products").createIndex({
      active: 1,
      product_type: 1,
      featured: -1,
      updated_at: -1,
    });
    await db
      .collection("content")
      .createIndex({ kind: 1, slug: 1 }, { unique: true });
    await db
      .collection("product_images")
      .createIndex({ product_id: 1, image: 1 }, { unique: true });
    await db.collection("logs").createIndex({ record_id: 1, created_at: -1 });
    await db
      .collection("repairs")
      .createIndex({ status: 1, branch: 1, created_at: -1 });
    for (const table of ["sessions", "limits"])
      await db
        .collection(table)
        .createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
    await db.collection("content").bulkWrite(
      initial.map((row) => ({
        updateOne: {
          filter: { kind: row.kind, slug: row.slug },
          update: { $setOnInsert: { ...row, id: randomUUID() } },
          upsert: true,
        },
      })),
    );
    console.log("MongoDB indexes and initial content ready.");
  } else if (mode === "admin") {
    const email = z
      .email()
      .parse(
        (process.env.ADMIN_EMAIL || (await prompt("Admin email: ")))
          .trim()
          .toLowerCase(),
      );
    const password =
      process.env.ADMIN_PASSWORD ||
      (await prompt("New password (12–128 characters, hidden): ", true));
    if (!password || password.length < 12 || password.length > 128)
      throw Error("Use a password of 12–128 characters.");
    await createOwner(email, password);
  } else if (mode === "postman") {
    if (await db.collection("profiles").findOne({}))
      throw Error("Staff already exist. Use Admin users.");
    const token = randomUUID();
    let busy = false;
    const server = createServer(async (req, res) => {
      const reply = (status, message) => {
        res.writeHead(status, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          Connection: "close",
        });
        res.end(JSON.stringify({ message }));
      };
      if (req.method !== "POST" || req.url !== "/api/admin/setup")
        return reply(404, "Unknown route");
      if (req.headers.authorization !== "Bearer " + token)
        return reply(401, "Invalid setup token");
      if (req.headers["content-type"]?.split(";")[0] !== "application/json")
        return reply(415, "Send JSON");
      let data;
      try {
        let body = "";
        req.setEncoding("utf8");
        for await (const part of req) {
          body += part;
          if (body.length > 4096) return reply(413, "Body too large");
        }
        data = z
          .strictObject({
            email: z.string().trim().toLowerCase().pipe(z.email()),
            password: z.string().min(12).max(128),
          })
          .parse(JSON.parse(body));
      } catch {
        return reply(
          400,
          "Enter a valid email and a password of 12–128 characters",
        );
      }
      if (busy) return reply(409, "Setup in progress");
      busy = true;
      try {
        if (await db.collection("profiles").findOne({}))
          return reply(409, "Staff already exist");
        await createOwner(data.email, data.password);
        reply(201, "Super Admin created");
      } catch {
        reply(500, "Could not confirm account creation. Check MongoDB.");
      } finally {
        server.close();
      }
    });
    server.requestTimeout = 15000;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => server.close(), 300000);
      timer.unref();
      server.once("error", reject);
      server.once("close", resolve);
      server.listen(3104, "127.0.0.1", () =>
        console.log(
          "POST http://127.0.0.1:3104/api/admin/setup\nBearer token (5 minutes): " +
            token,
        ),
      );
    });
  } else if (mode === "samples") {
    for (const { category, ...sample } of examples) {
      const c = await db
        .collection("content")
        .findOne({ kind: "categories", slug: category });
      if (!c) throw Error("Run npm run db:init first.");
      const now = new Date().toISOString();
      if (sample.main_image) {
        const id = z.uuid().parse(sample.main_image);
        const dir = join(
          process.env.PUBLIC_UPLOAD_DIR || "./public/uploads",
          "products",
        );
        const path = "products-" + id + ".webp";
        const dest = join(dir, path);
        await mkdir(dir, { recursive: true });
        try {
          await copyFile(
            new URL("./sample-images/" + id + ".webp", import.meta.url),
            dest,
            constants.COPYFILE_EXCL,
          );
        } catch (error) {
          if (error.code !== "EEXIST") throw error;
        }
        await db.collection("media").updateOne(
          { id },
          {
            $setOnInsert: {
              id,
              path,
              name: sample.name + " illustration.webp",
              folder: "products",
              bytes: (await stat(dest)).size,
              mime: "image/webp",
              created_at: now,
              testFixture: true,
            },
          },
          { upsert: true },
        );
      }
      await db.collection("products").updateOne(
        { slug: sample.slug },
        {
          $setOnInsert: {
            ...sample,
            id: randomUUID(),
            category_id: c.id,
            product_type: c.product_type,
            description: "Sample listing for catalogue testing only.",
            active: true,
            featured: true,
            price_visibility: false,
            availability_status: "Enquire for Availability",
            created_at: now,
            updated_at: now,
            testFixture: true,
          },
        },
        { upsert: true },
      );
      if (sample.main_image) {
        await db
          .collection("products")
          .updateOne(
            {
              slug: sample.slug,
              sku: sample.sku,
              testFixture: true,
              main_image: { $in: [null, ""] },
            },
            { $set: { main_image: sample.main_image } },
          );
      }
    }
    console.log("Sample listings ready.");
  } else if (mode === "clean-samples") {
    await db.collection("products").deleteMany({
      testFixture: true,
      variants: { $exists: false },
      slug: { $in: examples.map((e) => e.slug) },
    });
  } else throw Error("Unknown command");
} finally {
  await client.close();
}
