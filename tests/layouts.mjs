import assert from "node:assert/strict";

export async function checkSidebarNavigation(page) {
  await page.waitForLoadState("networkidle");
  const sidebar = await page.locator("aside.staff-nav").elementHandle();
  await sidebar.evaluate((el) => {
    el.scrollTop = 95;
  });
  const scroll = await sidebar.evaluate((el) => el.scrollTop);
  assert.ok(scroll > 0);
  async function checkSidebar() {
    assert.deepEqual(
      await sidebar.evaluate((el) => [
        el === document.querySelector("aside.staff-nav"),
        el.scrollTop,
        el.getBoundingClientRect().top,
        getComputedStyle(el).position,
        el.checkVisibility(),
      ]),
      [true, scroll, 0, "fixed", true],
    );
  }
  await page.route(
    "**/admin/products**",
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 850));
      await route.continue();
    },
    { times: 1 },
  );
  await page.locator('aside a[href="/admin/products"]').click();
  await page
    .locator(".route-pending, .admin-loading, .product-record")
    .first()
    .waitFor({ state: "attached", timeout: 3000 });
  await checkSidebar();
  await page.waitForURL("**/admin/products");
  await page.locator(".product-record").first().waitFor();
  await page.locator(".route-pending").waitFor({ state: "detached" });
  await checkSidebar();
  await page
    .locator('aside a[aria-current="page"][href="/admin/products"]')
    .waitFor();
  await page.locator('main a[href="/admin/products/new"]').click();
  await page.locator('main input[name="name"]').waitFor();
  await checkSidebar();
  await page.getByText("Back to list", { exact: false }).click();
  await page.locator(".product-record").first().waitFor();
  await checkSidebar();
  await page.locator("main input[name=q]").fill("iphone");
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await page.waitForURL(/q=iphone/);
  await page.locator(".product-record").first().waitFor();
  await checkSidebar();
  await page.locator(".product-record a").first().click();
  await page.locator(".stock-actions").waitFor();
  await checkSidebar();
  await page.goBack();
  await page.locator(".product-record").first().waitFor();
  await checkSidebar();
  console.log(
    "Persistent sidebar, slow navigation, add, filter, stock and back passed",
  );
}

export async function checkLayouts(page, adminPaths) {
  const failures = [];
  const widths = [
    320, 360, 390, 480, 600, 760, 768, 820, 1024, 1051, 1280, 1440, 1920, 2560,
  ];
  const routes = new Set([
    ...adminPaths,
    "/admin/login",
    "/admin/reset",
    "/admin/products/new",
    "/admin/profiles/new",
    "/admin/branches/new",
    "/",
    "/phones",
    "/accessories",
    "/phones/test-chargere-01",
    "/accessories/test-chargere-05",
    "/search",
    "/branches",
    "/branches/matara",
    "/branches/ambalangoda",
    "/contact",
    "/about",
    "/faq",
    "/policies/warranty",
    "/policies/returns",
    "/policies/privacy",
    "/policies/delivery",
    "/policies/terms",
    "/repairs",
    "/missing",
  ]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of routes) {
    const r = await page.goto(path);
    if (r.status() !== (path === "/missing" ? 404 : 200))
      failures.push([path, r.status()]);
    if (
      path.startsWith("/admin") &&
      !["/admin/login", "/admin/reset"].includes(path)
    )
      await page
        .locator(".admin-content")
        .waitFor({ state: "attached", timeout: 4000 });
    await page.evaluate(() => document.fonts.ready);
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 820 ? 420 : 900 });
      const issues = await page.evaluate(() => {
        const errors = [];
        if (document.documentElement.scrollWidth > innerWidth + 1)
          errors.push("overflow " + document.documentElement.scrollWidth);
        for (const a of document.querySelectorAll("a[href]")) {
          if (
            a.protocol.startsWith("http") &&
            a.origin !== location.origin &&
            (a.target !== "_blank" || !a.rel.includes("noopener"))
          )
            errors.push("external link");
        }
        for (const grid of document.querySelectorAll(
          ".tiles,.stock-metrics,.cats",
        )) {
          const rows = new Map(),
            actions = new Map();
          for (const el of grid.children) {
            const card = el.querySelector(":scope >article") || el;
            const box = card.getBoundingClientRect();
            const y = Math.round(box.top);
            if (!box.width) continue;
            const row = rows.get(y);
            if (row && Math.abs(row.height - box.height) > 2)
              errors.push("uneven " + grid.className);
            rows.set(y, box);
            if (grid.matches(".product-cards,.branch-cards")) {
              const button = card
                .querySelector(".btn")
                ?.getBoundingClientRect();
              if (
                button &&
                actions.has(y) &&
                Math.abs(actions.get(y) - button.bottom) > 2
              )
                errors.push("actions " + grid.className);
              if (button) actions.set(y, button.bottom);
            }
          }
        }
        const bar = document.querySelector(".bar");
        if (
          bar &&
          [...bar.children].some((x) => x.scrollWidth > x.clientWidth + 2)
        )
          errors.push("header fit");
        return [...new Set(errors)];
      });
      if (issues.length) failures.push([path, width, issues]);
    }
  }
  console.log(
    "Responsive checks",
    routes.size,
    widths.length,
    JSON.stringify(failures.slice(0, 20)),
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  assert.equal(failures.length, 0);
}
