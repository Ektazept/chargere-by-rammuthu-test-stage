import { database } from "@/lib/mongo";
import { base, blocks, ready } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const urls = ["", "phones", "accessories", "branches", "repairs", "faq"];
  for (const b of await blocks())
    if (["branches", "policies", "pages"].includes(b.kind))
      urls.push((b.kind === "pages" ? "" : b.kind + "/") + b.slug);
  if (ready) {
    const products = database()
      .collection("products")
      .find({ active: true }, { projection: { product_type: 1, slug: 1 } });
    for await (const product of products)
      urls.push(product.product_type + "/" + product.slug);
  }
  return urls.map((path) => ({ url: base + "/" + path }));
}
