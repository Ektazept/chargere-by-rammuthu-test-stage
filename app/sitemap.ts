import { base, blocks, storeReady, guest } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const urls = ["", "phones", "accessories", "branches", "repairs", "faq"];
  for (const b of await blocks())
    if (["branches", "policies", "pages"].includes(b.kind))
      urls.push((b.kind === "pages" ? "" : b.kind + "/") + b.slug);
  if (await storeReady())
    for (let i = 0; ; i += 500) {
      const { data } = await guest()
        .from("catalogue")
        .select("slug,product_type")
        .order("slug")
        .range(i, i + 499)
        .throwOnError();
      for (const p of data) urls.push(p.product_type + "/" + p.slug);
      if (data.length < 500) break;
    }
  return urls.map((path) => ({ url: base + "/" + path }));
}
