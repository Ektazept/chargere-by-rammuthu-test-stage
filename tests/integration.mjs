// Only run against a disposable local Supabase stack initialized from supabase/.
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import sharp from "sharp";
const {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_SERVICE_ROLE_KEY,
  SITE_URL,
} = process.env;
for (const url of [SUPABASE_URL, SITE_URL])
  assert.equal(new URL(url).hostname, "127.0.0.1");
const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY),
  guest = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const slug = "test-" + crypto.randomUUID(),
  email = slug + "@example.com",
  password = crypto.randomUUID();
const { data, error } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
});
if (error) throw error;
const id = data.user.id;
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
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
try {
  await admin
    .from("profiles")
    .insert({ id, name: "Integration test", role: "Super Admin" })
    .throwOnError();
  await page.goto("/admin/login");
  await field("email").fill(email);
  await field("password").fill(password);
  await page.getByText("Sign in", { exact: true }).click();
  await page.waitForURL("**/admin");
  await page.locator("aside").waitFor();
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
  const { data: media } = await admin
    .from("media")
    .select()
    .eq("name", image.name)
    .single()
    .throwOnError();
  await page.goto("/admin/phones/new");
  await field("name").fill(slug);
  await field("slug").fill(slug);
  await field("main_image").selectOption(media.id);
  await field("price").fill("100");
  await field("active").check();
  await page.getByText("Save changes").click();
  await page.getByText("Changes saved.").waitFor();
  const { data: product } = await guest
    .from("catalogue")
    .select()
    .eq("slug", slug)
    .single()
    .throwOnError();
  assert.equal(product.price, null);
  await page.goto("/phones/" + slug);
  await page.getByText("Ask for price").first().waitFor();
  await page.goto("/admin/inventory/" + product.id);
  await field("stock_quantity").fill("3");
  await page.getByText("Save changes").click();
  await page.getByText("Changes saved.").waitFor();
  assert.equal(
    (await admin.from("products").select().eq("id", product.id).single()).data
      .stock_quantity,
    3,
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
  const { data: repair } = await admin
    .from("repairs")
    .select()
    .eq("name", slug)
    .single()
    .throwOnError();
  assert.equal(repair.attachments.length, 1);
  assert.ok((await guest.from("repairs").select()).error);
  assert.ok(
    (await guest.storage.from("repairs").download(repair.attachments[0])).error,
  );
  await page.goto("/admin/repairs/" + repair.id);
  await page.getByText("Private photo 1", { exact: false }).waitFor();
  await field("status").selectOption("Contacted");
  await page.getByText("Save changes").click();
  await page.getByText("Changes saved.").waitFor();
  assert.equal(
    (await admin.from("repairs").select().eq("id", repair.id).single()).data
      .status,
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
  assert.equal(
    (await guest.from("catalogue").select().eq("slug", slug).throwOnError())
      .data.length,
    0,
  );
  await remove("media/" + media.id);
  await page.getByText("Changes saved.").waitFor();
  await admin
    .from("profiles")
    .update({ role: "Staff", permissions: ["products"] })
    .eq("id", id)
    .throwOnError();
  await page.goto("/admin/repairs");
  await page.getByText(/Page not found/).waitFor();
  console.log(
    "Price publication, search, reference guard, deletion and Staff denial passed",
  );
  console.log(
    "Login, dashboard, image upload, product, inventory and private repair workflow passed",
  );
} finally {
  await browser.close();
  await admin.from("products").delete().eq("slug", slug);
  for (const [table, bucket, name] of [
    ["media", "media", image.name],
    ["repairs", "repairs", slug],
  ]) {
    const { data } = await admin
      .from(table)
      .delete()
      .eq("name", name)
      .select()
      .throwOnError();
    for (const r of data)
      await admin.storage.from(bucket).remove(r.attachments || [r.path]);
  }
  await admin.auth.admin.deleteUser(id);
}
