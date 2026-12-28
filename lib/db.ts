import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createClient as serverClient } from "@/utils/supabase/server";
import { supabaseUrl, supabaseKey } from "@/utils/supabase/config";
import { cookies } from "next/headers";
import { cache } from "react";
import initial from "./initial.json";
const url = supabaseUrl!,
  key = supabaseKey!;
export const ready = Boolean(url && key);
export const base = process.env.SITE_URL || "http://localhost:3000";
export const asset = (path: string) =>
  path.startsWith("/") ? path : url + "/storage/v1/object/public/media/" + path;
export const service = () =>
  createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
export const guest = () =>
  createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });
export async function session(write = false) {
  return serverClient(await cookies(), write);
}
export type Block = (typeof initial)[number] & {
  id?: string;
  image?: string;
  media?: { path: string };
  whatsapp?: string;
  coordinates?: string;
  seo_title?: string;
  seo_description?: string;
};
// Only fall back before migration. Connection and permission failures must surface.
const publishedContent = cache(async (): Promise<Block[] | null> => {
  if (!ready) return null;
  const { data, error } = await guest()
    .from("content")
    .select("*,media(path)")
    .eq("active", true)
    .order("position");
  if (error?.code === "PGRST205") return null;
  if (error) throw error;
  return data as Block[];
});
export const blocks = async (): Promise<Block[]> =>
  (await publishedContent()) ?? initial;
export const storeReady = async () => (await publishedContent()) !== null;
export type Query = Record<string, string>;
export type Product = {
  id: string;
  name: string;
  slug: string;
  model: string;
  brand: string;
  price: number;
  previous_price: number;
  product_type: string;
  photo: string;
  gallery: string[];
  availability_status: string;
  description: string;
  condition: string;
  storage: string;
  ram: string;
  colour: string;
  compatibility: string;
  warranty_information: string;
  updated_at: string;
  specifications: Record<string, string>;
  seo_title: string;
  seo_description: string;
};
export const pageNumber = (n: string) =>
  Math.min(10000, Math.max(1, parseInt(n) || 1));
export const clean = (v: string) =>
  String(v)
    .replace(/[^\p{L}\p{M}\d -]/gu, " ")
    .trim()
    .slice(0, 90);
export async function catalog(
  type: string,
  q: Query = {},
  limit = 12,
): Promise<{ items: Product[]; total: number }> {
  if (!(await storeReady())) return { items: [], total: 0 };
  let query = guest().from("catalogue").select("*", { count: "exact" });
  if (type) query = query.eq("product_type", type);
  for (const field of [
    "category",
    "brand",
    "storage",
    "availability_status",
    "condition",
    "slug",
    "featured",
  ])
    if (q[field] && (field !== "featured" || q[field] === "true"))
      query = query.eq(field, q[field]);
  if (q.q) query = query.ilike("search", "%" + clean(q.q) + "%");
  if (q.min && Number.isFinite(+q.min)) query = query.gte("price", +q.min);
  if (q.max && Number.isFinite(+q.max)) query = query.lte("price", +q.max);
  if (q.sort === "Lowest" || q.sort === "Highest")
    query = query.order("price", {
      ascending: q.sort === "Lowest",
      nullsFirst: false,
    });
  const start = (pageNumber(q.page) - 1) * limit;
  const { data, count, error } = await query
    .order("featured", { ascending: false })
    .order("updated_at", { ascending: false })
    .order("id")
    .range(start, start + limit - 1);
  if (error) throw error;
  return { items: data, total: count || 0 };
}
export const product = cache(
  async (type: string, slug: string) =>
    (await catalog(type, { slug }, 1)).items[0],
);
