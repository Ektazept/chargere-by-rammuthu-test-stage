import "server-only";
import { modelPattern } from "./search";
import { cache } from "react";
import type { Document } from "mongodb";
import initial from "./initial.json";
import { database, ready } from "./mongo";
export { ready };
export const base = process.env.SITE_URL || "http://localhost:3000";
export const asset = (file: string) =>
  file.startsWith("/") ? file : "/api/files/media/" + file;
export const storeReady = async () => ready;
export type Block = (typeof initial)[number] & {
  id?: string;
  image?: string;
  media?: { path: string };
  whatsapp?: string;
  coordinates?: string;
  seo_title?: string;
  seo_description?: string;
};

const lookup = (
  from: string,
  localField: string,
  as: string,
  filter: Document = {},
) => ({
  $lookup: {
    from,
    localField,
    foreignField: "id",
    as,
    pipeline: [{ $match: filter }],
  },
});
export const blocks = cache(async (): Promise<Block[]> => {
  if (!ready) return initial;
  return database()
    .collection("content")
    .aggregate<Block>([
      { $match: { active: true } },
      { $sort: { position: 1, id: 1 } },
      lookup("media", "image", "media"),
      { $set: { media: { $first: "$media" } } },
      { $project: { _id: 0, "media._id": 0 } },
    ])
    .toArray();
});
export type Query = Record<string, string>;
export type PublicOption = {
  id: string;
  storage: string;
  ram: string;
  colour: string;
  region: string;
  network: string;
  condition: string;
  ambalangoda: number;
  matara: number;
};
export type Product = {
  variants?: PublicOption[];
  warranty_provider?: string;
  invoice?: string;
  returns?: string;
  os?: string;
  network?: string;
  chipset?: string;
  battery?: string;

  id: string;
  name: string;
  slug: string;
  model: string;
  brand: string;
  price: number;
  previous_price: number;
  product_type: string;
  category: string;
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
  const filter: Document = { active: true };
  if (type) filter.product_type = type;
  const optionFilters = Object.fromEntries(
    ["storage", "condition", "network", "ram", "colour", "region"]
      .filter((k) => q[k])
      .map((k) => [k, q[k]]),
  );
  if (Object.keys(optionFilters).length)
    filter.$or = [
      { variants: { $elemMatch: optionFilters } },
      { variants: { $exists: false }, ...optionFilters },
    ];
  for (const field of [
    "availability_status",
    "slug",
    "os",
    "battery",
    "chipset",
  ])
    if (q[field]) filter[field] = q[field];
  if (q.featured === "true") filter.featured = true;
  const price: Document = {};
  if (q.min && Number.isFinite(+q.min)) price.$gte = +q.min;
  if (q.max && Number.isFinite(+q.max)) price.$lte = +q.max;
  if (Object.keys(price).length) {
    filter.price_visibility = true;
    filter.price = price;
  }
  const match: Document = {};
  if (q.category) match.category = q.category;
  if (q.brand) match.brand = q.brand;
  if (q.q)
    match.$or = ["brand", "model", "name", "sku"].map((k) => ({
      [k]: modelPattern(clean(q.q)),
    }));
  const sort: Document = {};
  if (["Lowest", "Highest"].includes(q.sort)) {
    sort.priced = -1;
    sort.price = q.sort === "Lowest" ? 1 : -1;
  }
  Object.assign(sort, { featured: -1, updated_at: -1, id: 1 });
  const [result] = await database()
    .collection("products")
    .aggregate<{ items: Product[]; count: { total: number }[] }>([
      { $match: filter },
      ...brandJoin,
      lookup("content", "category_id", "categories", {
        active: true,
        kind: "categories",
      }),
      {
        $set: {
          category: { $first: "$categories.slug" },
          priced: { $and: ["$price_visibility", { $isNumber: "$price" }] },
        },
      },
      {
        $set: {
          price: { $cond: ["$priced", "$price", null] },
          previous_price: { $cond: ["$priced", "$previous_price", null] },
        },
      },
      { $match: match },
      {
        $facet: {
          count: [{ $count: "total" }],
          items: [
            { $sort: sort },
            { $skip: (pageNumber(q.page) - 1) * limit },
            { $limit: limit },
            lookup("media", "main_image", "images"),
            {
              $lookup: {
                from: "product_images",
                localField: "id",
                foreignField: "product_id",
                as: "gallery",
                pipeline: [
                  { $sort: { position: 1 } },
                  lookup("media", "image", "media"),
                  { $set: { path: { $first: "$media.path" } } },
                ],
              },
            },
            {
              $set: {
                variants: {
                  $map: {
                    input: { $ifNull: ["$variants", []] },
                    as: "v",
                    in: {
                      id: "$$v.id",
                      storage: "$$v.storage",
                      ram: "$$v.ram",
                      colour: "$$v.colour",
                      condition: "$$v.condition",
                      network: "$$v.network",
                      region: "$$v.region",
                      ambalangoda: {
                        $subtract: [
                          "$$v.stock.ambalangoda",
                          "$$v.held.ambalangoda",
                        ],
                      },
                      matara: {
                        $subtract: ["$$v.stock.matara", "$$v.held.matara"],
                      },
                    },
                  },
                },
                photo: { $first: "$images.path" },
                gallery: "$gallery.path",
              },
            },
            {
              $unset: [
                "_id",
                "images",
                "categories",
                "brands",
                "stock_quantity",
                "priced",
                "price_visibility",
                "_references",
              ],
            },
          ],
        },
      },
    ])
    .toArray();
  return { items: result.items, total: result.count[0]?.total ?? 0 };
}
const brandJoin = [
  lookup("brands", "brand_id", "brands", { active: true }),
  { $set: { brand: { $first: "$brands.name" } } },
];
export async function facets() {
  if (!ready) return [];
  return database()
    .collection("products")
    .aggregate<Record<string, string>>([
      { $match: { active: true } },
      ...brandJoin,
      { $unwind: { path: "$variants", preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: {
            brand: "$brand",
            storage: { $ifNull: ["$variants.storage", "$storage"] },
            ram: { $ifNull: ["$variants.ram", "$ram"] },
            colour: { $ifNull: ["$variants.colour", "$colour"] },
            network: { $ifNull: ["$variants.network", "$network"] },
            region: "$variants.region",
            os: "$os",
            battery: "$battery",
            chipset: "$chipset",
            product_type: "$product_type",
          },
        },
      },
      { $replaceWith: "$_id" },
      { $sort: { brand: 1, storage: 1 } },
    ])
    .toArray();
}
export const product = cache(
  async (type: string, slug: string) =>
    (await catalog(type, { slug }, 1)).items[0],
);
