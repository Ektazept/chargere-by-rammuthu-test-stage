"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { access } from "./access";
import { service } from "./db";
import {
  modules,
  choices,
  flags,
  numeric,
  relations,
  long,
  mandatory,
  type Module,
} from "./modules";
function parse(m: Module, data: FormData) {
  const row: Record<string, unknown> = {};
  for (const k of m.fields) {
    if (
      (m.type === "accessories" &&
        ["ram", "storage", "condition", "colour"].includes(k)) ||
      (m.type === "phones" && k === "compatibility")
    )
      continue;
    const v = String(data.get(k) || "").trim();
    if (flags.includes(k)) row[k] = data.has(k);
    else if (k === "permissions")
      row[k] = z.array(z.enum(choices.permissions)).parse(data.getAll(k));
    else if (!v && !mandatory(m, k))
      row[k] = k === "specifications" ? {} : null;
    else if (k === "specifications")
      row[k] = z
        .record(z.string().max(80), z.union([z.string().max(500), z.number()]))
        .parse(JSON.parse(v));
    else if (choices[k]) row[k] = z.enum(choices[k]).parse(v);
    else if (relations[k] || k === "id") row[k] = z.uuid().parse(v);
    else if (k === "slug")
      row[k] = z
        .string()
        .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
        .max(150)
        .parse(v);
    else if (k === "link")
      row[k] = z
        .string()
        .regex(/^(https:\/\/[^\s\\]+|\/(?!\/)[^\s\\]*)$/)
        .max(1500)
        .parse(v);
    else if (["phone", "alternate", "whatsapp"].includes(k))
      row[k] = z
        .string()
        .regex(/^\+?[\d ()-]{8,22}$/)
        .parse(v);
    else if (numeric.includes(k))
      row[k] = z.coerce
        .number()
        .min(0)
        .max(999999999)
        .multipleOf(["position", "stock_quantity"].includes(k) ? 1 : 0.01)
        .parse(v);
    else
      row[k] = z
        .string()
        .min(1)
        .max(long.includes(k) ? 20000 : 500)
        .parse(v);
  }
  if (m.type) row.product_type = m.type;
  if (m.kind) row.kind = m.kind;
  return row;
}
export async function manage(key: string, id: string, data: FormData) {
  const user = await access(true),
    m = Object.hasOwn(modules, key) ? modules[key] : null;
  if (!m || !user?.can(m.area) || !m.fields.length) redirect("/admin/login");
  const { db, profile } = user,
    action = data.get("action"),
    path = "/admin/" + key;
  let failure = "";
  try {
    if (id) z.uuid().parse(id);
    if (m.table === "profiles" && profile.id === id) throw Error();
    if (action === "bulk" && m.table === "products" && key !== "inventory") {
      const ids = z
        .array(z.uuid())
        .min(1)
        .max(30)
        .parse(data.getAll("selected"));
      await db
        .from("products")
        .update({ active: false })
        .in("id", ids)
        .select("id")
        .throwOnError();
    } else if (action === "delete") {
      if (!id || (m.existing && key !== "media") || !data.has("confirm"))
        throw Error();
      const { data: removed } = await db
        .from(m.table)
        .delete()
        .eq("id", id)
        .select()
        .single()
        .throwOnError();
      if (key === "media") {
        const result = await service()
          .storage.from("media")
          .remove([removed.path]);
        if (result.error) failure = "cleanup";
      }
    } else {
      const row = parse(m, data);
      if (!id && m.existing) throw Error();
      if (m.table === "profiles" && id && id !== row.id) throw Error();
      if (row.category_id)
        await db
          .from("content")
          .select("id")
          .eq("kind", "categories")
          .eq("id", row.category_id)
          .eq("product_type", row.product_type)
          .single()
          .throwOnError();
      if (id) {
        let query = db.from(m.table).update(row).eq("id", id);
        if (m.kind) query = query.eq("kind", m.kind);
        if (m.table === "products")
          query = query.eq("updated_at", String(data.get("version")));
        await query.select("id").single().throwOnError();
      } else
        await db.from(m.table).insert(row).select("id").single().throwOnError();
    }
  } catch (e) {
    failure =
      e instanceof z.ZodError || e instanceof SyntaxError ? "invalid" : "save";
  }
  revalidatePath("/", "layout");
  redirect(path + (failure ? "?error=" + failure : "?saved=1"));
}
