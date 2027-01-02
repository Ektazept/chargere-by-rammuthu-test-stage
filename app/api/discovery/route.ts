import { catalog, clean } from "@/lib/db";
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = Object.fromEntries(url.searchParams);
  if (url.search.length > 1500) return new Response(null, { status: 400 });
  const type = ["phones", "accessories"].includes(q.type) ? q.type : "";
  if (!q.filters && clean(q.q || "").length < 2)
    return Response.json({ items: [], total: 0 });
  const { total, items } = await catalog(type, { ...q, page: "1" }, 6);
  return Response.json(
    {
      total,
      items: items.map((p) => ({
        name: p.name,
        model: p.model,
        href: "/" + p.product_type + "/" + p.slug,
      })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
