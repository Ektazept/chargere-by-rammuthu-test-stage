import { availability, conditions, statuses } from "./common";
export type Module = {
  table: string;
  area: string;
  fields: string[];
  kind?: string;
  type?: string;
  existing?: boolean;
  title?: string;
};
const products =
  "name slug sku product_type model brand_id category_id price price_visibility previous_price availability_status storage ram colour condition compatibility os chipset network battery specifications description warranty_provider warranty_information invoice returns main_image featured active seo_title seo_description".split(
    " ",
  );
function product(type?: string): Module {
  return { table: "products", area: "products", fields: products, type };
}
function content(kind: string, extra = "", title?: string): Module {
  return {
    table: "content",
    area: "content",
    kind,
    title,
    fields: ("name slug " + extra + " position active")
      .split(" ")
      .filter(Boolean),
  };
}
export const modules: Record<string, Module> = {
  products: product(),
  phones: product("phones"),
  accessories: product("accessories"),
  categories: content("categories", "product_type image"),
  brands: { table: "brands", area: "products", fields: ["name", "active"] },
  inventory: {
    table: "products",
    area: "products",
    existing: true,
    title: "Branch inventory",
    fields: [],
  },
  gallery: {
    table: "product_images",
    area: "products",
    fields: ["product_id", "image", "position"],
    title: "Product gallery",
  },
  repairs: {
    table: "repairs",
    area: "repairs",
    existing: true,
    fields: "status assigned notes diagnostic_fee quotation completion".split(
      " ",
    ),
  },
  issues: content("issues", "", "Repair categories"),
  branches: content(
    "branches",
    "address phone alternate whatsapp hours coordinates link confirmation body image seo_title seo_description",
  ),
  homepage: content("homepage", "body image link", "Homepage content"),
  media: {
    table: "media",
    area: "media",
    existing: true,
    fields: ["name"],
    title: "Media library",
  },
  faq: content("faq", "body", "FAQs"),
  testimonials: content("testimonials", "body"),
  pages: content(
    "pages",
    "body image seo_title seo_description",
    "Website pages",
  ),
  navigation: content("navigation", "link"),
  social: content("social", "link body", "Social media"),
  delivery: content("delivery", "body link"),
  policies: content("policies", "body seo_title seo_description"),
  seo: content("seo", "body", "SEO settings"),
  profiles: {
    table: "profiles",
    area: "profiles",
    fields: ["email", "name", "role", "permissions", "active"],
    title: "Admin users",
  },
  logs: {
    table: "logs",
    area: "logs",
    existing: true,
    fields: [],
    title: "Activity logs",
  },
  settings: content("settings", "body whatsapp", "Website settings"),
};
export const choices: Record<string, string[]> = {
  status: statuses,
  warranty_provider: ["Manufacturer", "Shop", "Extended protection"],
  invoice: ["Invoice available", "Tax invoice available"],
  condition: conditions,
  availability_status: availability,
  product_type: ["phones", "accessories"],
  role: ["Super Admin", "Admin", "Staff"],
  permissions: ["products", "content", "media", "repairs", "logs"],
};
export const flags = ["active", "price_visibility", "featured", "confirmation"];
export const numeric = [
  "position",
  "price",
  "previous_price",
  "quotation",
  "diagnostic_fee",
];
export const long = [
  "body",
  "specifications",
  "description",
  "warranty_information",
  "completion",
  "notes",
  "hours",
];
export const relations: Record<string, string> = {
  main_image: "media",
  image: "media",
  assigned: "profiles",
  category_id: "categories",
  brand_id: "brands",
  product_id: "products",
  branch: "branches",
  issue: "issues",
};
export const required = [
  "name",
  "slug",
  "role",
  "product_type",

  "status",
  "position",
  "product_id",
  "email",
];
export function mandatory(m: Module, k: string) {
  return (
    required.includes(k) ||
    (m.table === "product_images" && k === "image") ||
    (m.kind === "branches" && ["phone", "address"].includes(k)) ||
    (["navigation", "social"].includes(m.kind || "") && k === "link")
  );
}
