import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
for (const width of [1440, 390, 820]) {
  await page.setViewportSize({ width, height: 980 });
  for (const path of width === 1440
    ? " phones accessories branches branches/matara branches/ambalangoda repairs contact faq about policies/privacy policies/terms policies/delivery policies/warranty policies/returns search missing sitemap.xml robots.txt admin admin/login".split(
        " ",
      )
    : ["", "phones", "repairs", "branches", "admin/login"]) {
    const response = await page.goto(
      (process.env.TEST_URL || "http://127.0.0.1:3000") + "/" + path,
    );
    if (path === "admin") await page.waitForURL("**/admin/login");
    if (response.status() !== (path === "missing" ? 404 : 200))
      throw Error(path + " " + response.status());
    if (
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )
    )
      throw Error("Overflow " + path + width);
    if (!path) {
      await page.waitForTimeout(700);
      await page.screenshot({ path: "/tmp/store" + width + ".png" });
    }
  }
}
await page.goto((process.env.TEST_URL || "http://127.0.0.1:3000") + "/");
await page.getByRole("button", { name: "Menu", exact: true }).click();
await page.getByRole("dialog").getByText("Branches").click();
await page.waitForURL("**/branches");
await page.getByRole("button", { name: "Search", exact: true }).click();
await page.getByLabel("Search products").fill("headphones");
await page.getByRole("button", { name: "Submit search" }).click();
await page.waitForURL("**/search?q=headphones");
await browser.close();
if (errors.length) throw Error(errors.join("\n"));
console.log(
  "Routes, responsive layouts, admin redirect, drawer and search passed",
);
