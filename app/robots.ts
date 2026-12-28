import { base } from "@/lib/db";
export default function robots() {
  return {
    rules: { userAgent: "*", disallow: ["/admin", "/api/"] },
    sitemap: base + "/sitemap.xml",
  };
}
