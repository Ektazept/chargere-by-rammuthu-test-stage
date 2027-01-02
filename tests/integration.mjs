import { checkLayouts, checkSidebarNavigation } from "./layouts.mjs";
import { promisify } from "node:util";
import { chromium } from "playwright-core";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { spawn, execFile } from "node:child_process";
import { mkdtemp, rm, readdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import sharp from "sharp";
const production = process.env.TEST_PRODUCTION === "1";
const port = production ? "3105" : "3103";
const SITE_URL = "http://127.0.0.1:" + port;
const UPLOAD_DIR = await mkdtemp(join(tmpdir(), "chargere-test-"));
const repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
const MONGODB_URI = repl.getUri("test_store");
const client = new MongoClient(MONGODB_URI),
  db = client.db();
const env = {
  ...process.env,
  MONGODB_URI,
  MONGODB_DB: "test_store",
  SITE_URL,
  UPLOAD_DIR,
  PUBLIC_UPLOAD_DIR: join(UPLOAD_DIR, "public"),
  LOCAL_INTEGRATION: production ? "0" : "1",
  RESEND_API_KEY: "",
  MAIL_FROM: "",
};
const slug = "test-" + crypto.randomUUID(),
  email = slug + "@example.com",
  password = crypto.randomUUID();
let browser, server;
try {
  async function setup(mode) {
    await promisify(execFile)(process.execPath, ["scripts/setup.mjs", mode], {
      env: { ...env, ADMIN_EMAIL: email, ADMIN_PASSWORD: password },
      timeout: 30000,
    });
  }
  await setup("init");
  await setup("samples");
  const original = { slug: "test-chargere-01" };
  const { main_image } = await db.collection("products").findOne(original);
  await db
    .collection("products")
    .updateOne(original, { $unset: { main_image: "" } });
  await setup("samples");
  assert.ok(main_image);
  assert.equal(
    (await db.collection("products").findOne(original)).main_image,
    main_image,
  );
  assert.equal(
    await db.collection("products").countDocuments({ testFixture: true }),
    14,
  );
  assert.equal(
    await db.collection("media").countDocuments({ testFixture: true }),
    14,
  );
  await setup("admin");
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      production ? "start" : "dev",
      "-H",
      "127.0.0.1",
      "-p",
      port,
    ],
    { env, stdio: "inherit" },
  );
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw Error("Next exited early");
    const response = await fetch(SITE_URL + "/admin/login").catch(() => null);
    if (response?.ok) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  });
  const page = await browser.newPage({ baseURL: SITE_URL });
  page.setDefaultTimeout(30000);
  const field = (k) => page.locator('form [name="' + k + '"]');
  const image = {
    name: slug + ".png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 60, height: 60, channels: 3, background: "red" },
    })
      .png()
      .toBuffer(),
  };
  async function signIn() {
    await page.goto("/admin/login");
    await field("email").fill(email);
    await field("password").fill(password);
    await page.getByText("Sign in", { exact: true }).click();
  }
  await page.goto("/");
  await page.getByText("Mint Duo (Test)").first().waitFor();
  for (const route of ["/phones", "/accessories"]) {
    await page.goto(route);
    assert.equal(
      await page.locator(".product-cards .category-preview").count(),
      0,
    );
    const cards = page.locator(".product-cards .product-photo-frame img");
    assert.equal(await cards.count(), 7);
    await cards.evaluateAll((images) =>
      Promise.all(
        images.map((img) => {
          img.loading = "eager";
          return img.decode();
        }),
      ),
    );
  }
  for (const url of [
    "/phones/test-chargere-01",
    "/accessories/test-chargere-08",
    "/phones/test-chargere-09",
    "/accessories/test-chargere-14",
  ]) {
    await page.goto(url);
    const photo = page.locator(".zoom-open .photo");
    await photo.scrollIntoViewIfNeeded();
    assert.ok(
      await photo.evaluate(async (el) => {
        await el.decode();
        const style = getComputedStyle(el);
        return (
          style.objectFit === "contain" &&
          style.transform === "none" &&
          el.naturalWidth > 0
        );
      }),
    );
  }
  await signIn();
  await page.waitForURL("**/admin");
  await page.locator("aside").waitFor();
  await checkSidebarNavigation(page);
  if (process.env.CHECK_LAYOUTS) {
    await checkLayouts(
      page,
      await page
        .locator("aside a")
        .evaluateAll((nodes) => nodes.map((n) => n.pathname)),
    );
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/admin");
  }
  for (const path of await page
    .locator("aside a")
    .evaluateAll((nodes) => nodes.map((n) => n.pathname))) {
    const response = await page.goto(path);
    assert.equal(response.status(), 200, path);
    assert.equal(await page.getByText("Try again").count(), 0, path);
  }
  await page.goto("/admin/media");
  await page.waitForLoadState("networkidle");
  await page.locator("input[type=file]").setInputFiles(image);
  await page.getByText("1 uploaded").waitFor();
  const media = await db.collection("media").findOne({ name: image.name });
  assert.equal(
    (await fetch(SITE_URL + "/api/files/media/" + media.path)).status,
    200,
  );
  await page.goto("/admin/phones/new");
  await field("name").fill(slug);
  await field("slug").fill(slug);
  await field("main_image").selectOption(media.id);
  await field("price").fill("100");
  await field("active").check();
  const originalNav = await page.locator("aside.staff-nav").elementHandle();
  await page.getByText("Save changes").click();
  await page.getByText("Changes saved.").waitFor();
  assert.ok(
    await originalNav.evaluate(
      (el) =>
        el === document.querySelector("aside.staff-nav") &&
        el.checkVisibility(),
    ),
  );
  console.log("Sidebar persisted after save");
  const product = await db.collection("products").findOne({ slug });
  assert.equal(product.price_visibility, false);
  await page.goto("/phones/" + slug);
  await page.getByText("Ask for price").first().waitFor();
  const device = await db
    .collection("products")
    .findOne({ slug: "test-chargere-01" });
  let inventory = "/admin/inventory/" + device.id;
  await page.goto("/admin/inventory");
  await page.getByText("Shared buffer").first().waitFor();

  async function move(action, location, serials, destination, note, expected) {
    await page.goto(inventory);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: action, exact: true }).click();
    await field("location").selectOption(location);
    if (destination) await field("destination").selectOption(destination);
    if (note) await field("note").fill(note);
    if (typeof serials === "number")
      await field("quantity").fill(String(serials));
    else await field("serials").fill(serials);
    await page.locator(".work button[type=submit]").click();
    if (expected)
      await page.getByRole("alert").filter({ hasText: expected }).waitFor();
    else await page.locator(".work [role=status]").waitFor();
  }
  await move("Receive stock", "buffer", "TEST001 TEST002");
  await move(
    "Receive stock",
    "buffer",
    "TEST001",
    null,
    null,
    /already recorded/,
  );
  await move("Transfer", "buffer", "TEST001", "matara");
  await move(
    "Transfer",
    "matara",
    "TEST002",
    "ambalangoda",
    null,
    /serial does not match/,
  );
  await move("Reserve", "matara", "TEST001", null, "TEST-1");
  await move("Record sale", "matara", "TEST001", null, "TEST-1", /Not enough/);
  await move("Complete pickup", "matara", "TEST001", null, "TEST-1");
  await move("Customer return", "matara", "TEST001", null, "TEST-1");
  await move("Transfer", "matara", "TEST001", "ambalangoda");
  const tracked = await db.collection("products").findOne({ id: device.id });
  assert.equal(tracked.stock_quantity, 2);
  assert.deepEqual(tracked.variants[0].stock, {
    ambalangoda: 1,
    matara: 0,
    buffer: 1,
  });
  assert.equal(
    await db.collection("movements").countDocuments({ product: device.id }),
    6,
  );
  const response = await page.goto("/phones/" + device.slug);
  assert.ok(!(await response.text()).includes("TEST001"));
  await page.getByText("Ambalangoda · 1").first().waitFor();
  await page.getByText("Matara · 0").first().waitFor();
  const matches = await page.request.get("/api/discovery?q=iphnoe");
  assert.ok((await matches.json()).total >= 2);
  const accessory = await db
    .collection("products")
    .findOne({ product_type: "accessories" });
  const phoneRoute = inventory;
  inventory = "/admin/inventory/" + accessory.id;
  await move("Receive stock", "buffer", 5);
  await move("Transfer", "buffer", 3, "matara");
  await move("Record sale", "matara", 4, null, "REF-2", /Not enough/);
  const counted = await db.collection("products").findOne({ id: accessory.id });
  assert.deepEqual(counted.variants[0].stock, {
    ambalangoda: 0,
    matara: 3,
    buffer: 2,
  });
  inventory = phoneRoute;
  await page.setViewportSize({ width: 390, height: 900 });
  for (const route of [
    inventory,
    "/admin/inventory",
    "/admin/products/new",
    "/admin/repairs",
  ]) {
    await page.goto(route);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      route,
    );
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  console.log(
    "Stock transfers, duplicate prevention, reservations, returns, history and mobile layouts passed",
  );
  await page.goto("/repairs");
  await page.waitForLoadState("networkidle");
  for (const [k, v] of Object.entries({
    name: slug,
    phone: "0000000000",
    brand: "Test",
    model: "Test",
    description: slug,
  }))
    await field(k).fill(v);
  await field("photos").setInputFiles(image);
  await field("consent").check();
  await page.getByText("Send enquiry").click();
  await page.getByText(/Enquiry received/).waitFor();
  const repair = await db.collection("repairs").findOne({ name: slug });
  assert.equal(repair.attachments.length, 1);
  const privateURL = SITE_URL + "/api/files/repairs/" + repair.attachments[0];
  assert.equal((await fetch(privateURL)).status, 404);
  assert.equal((await page.request.get(privateURL)).status(), 200);
  await page.goto("/admin/repairs/" + repair.id);
  await page.getByText("Private photo 1", { exact: false }).waitFor();
  await field("status").selectOption("Contacted");
  await page.getByText("Save changes").click();
  await page.getByText("Changes saved.").waitFor();
  assert.equal(
    (await db.collection("repairs").findOne({ name: slug })).status,
    "Contacted",
  );
  await page.goto("/admin/phones/" + product.id);
  await field("price_visibility").check();
  await page.getByText("Save changes").click();
  await page.getByText("Changes saved.").waitFor();
  await page.goto("/search?q=" + slug + "&min=50&max=120");
  await page.getByText("LKR 100").first().waitFor();
  async function remove(path) {
    await page.goto("/admin/" + path);
    await page.getByText("Delete permanently").click();
    await field("confirm").check();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
  }
  await remove("media/" + media.id);
  await page.getByText(/Unable to save/).waitFor();
  await remove("phones/" + product.id);
  await page.getByText("Changes saved.").waitFor();
  assert.equal(await db.collection("products").countDocuments({ slug }), 0);
  await remove("media/" + media.id);
  await page.getByText("Changes saved.").waitFor();
  assert.equal(
    (await fetch(SITE_URL + "/api/files/media/" + media.path)).status,
    404,
  );
  assert.deepEqual(
    (await readdir(join(UPLOAD_DIR, "public", "products"))).sort(),
    (await db.collection("media").find({ testFixture: true }).toArray())
      .map((m) => m.path)
      .sort(),
  );
  assert.deepEqual(
    await readdir(join(UPLOAD_DIR, "repairs")),
    repair.attachments,
  );
  await page.goto("/admin/reset");
  const newPassword = crypto.randomUUID();
  await field("password").fill(newPassword);
  await page.getByText("Update password").click();
  await page.getByText("Password updated. Sign in again.").waitFor();
  await signIn();
  await page.getByText(/Email or password incorrect/).waitFor();
  await field("email").fill(email);
  await field("password").fill(newPassword);
  await page.getByText("Sign in", { exact: true }).click();
  await page.waitForURL("**/admin");
  assert.equal((await page.request.get(privateURL)).status(), 200);
  await db
    .collection("profiles")
    .updateOne(
      { email },
      { $set: { role: "Staff", permissions: ["products"] } },
    );
  assert.equal((await page.request.get(privateURL)).status(), 404);
  await page.goto("/admin/repairs");
  await page.getByText(/Page not found/).waitFor();
  console.log(
    "Price publication, search, reference guard, deletion and Staff denial passed",
  );
  console.log(
    "Login, dashboard, image upload, product, inventory and private repair workflow passed",
  );
  await setup("clean-samples");
  assert.equal(await db.collection("products").countDocuments({}), 2);
} finally {
  await browser?.close();
  server?.kill();
  await client.close();
  await repl.stop();
  await rm(UPLOAD_DIR, { recursive: true, force: true });
}
