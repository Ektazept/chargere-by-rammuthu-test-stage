"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { access } from "./access";
import { atomic, audit } from "./mongo";
import { cleanup } from "./uploads";
import { hashPassword } from "./password.mjs";
import type { Db, ClientSession, Document } from "mongodb";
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
    let v = String(data.get(k) || "").trim();
    if (k === "slug" && !v)
      v =
        String(data.get("name") || "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 150) || crypto.randomUUID();
    if (k === "specifications") {
      const values = data.getAll("specValue");
      const entries = data.getAll("specKey").map((name, i) => [
        z
          .string()
          .trim()
          .min(1)
          .max(80)
          .regex(/^[^$.]+$/)
          .parse(name),
        z.string().trim().min(1).max(500).parse(values[i]),
      ]);
      if (new Set(entries.map((x) => x[0])).size !== entries.length)
        throw Error("Duplicate feature");
      row[k] = Object.fromEntries(entries);
      continue;
    }
    if (flags.includes(k)) row[k] = data.has(k);
    else if (k === "permissions")
      row[k] = z.array(z.enum(choices.permissions)).parse(data.getAll(k));
    else if (!v && !mandatory(m, k)) row[k] = null;
    else if (choices[k]) row[k] = z.enum(choices[k]).parse(v);
    else if (relations[k] || k === "id") row[k] = z.uuid().parse(v);
    else if (k === "email") row.email = z.email().parse(v.toLowerCase());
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
// Touch referenced records during a write so a concurrent deletion conflicts.
async function linkRecords(db: Db, session: ClientSession, row: Document) {
  for (const [field, ref] of Object.entries(relations)) {
    if (!row[field]) continue;
    const target = modules[ref],
      filter: Document = { id: row[field] };
    if (target.kind) filter.kind = target.kind;
    if (field === "category_id") filter.product_type = row.product_type;
    if (field === "assigned") {
      filter.active = true;
      filter.$or = [
        { role: { $in: ["Admin", "Super Admin"] } },
        { permissions: "repairs" },
      ];
    }
    const result = await db
      .collection(target.table)
      .updateOne(filter, { $inc: { _references: 1 } }, { session });
    if (!result.matchedCount) throw Error("Invalid reference");
  }
}
async function checkDeletion(
  db: Db,
  session: ClientSession,
  table: string,
  id: string,
) {
  const references: Record<string, [string, string][]> = {
    media: [
      ["content", "image"],
      ["products", "main_image"],
      ["product_images", "image"],
    ],
    content: [
      ["products", "category_id"],
      ["repairs", "branch"],
      ["repairs", "issue"],
    ],
    brands: [["products", "brand_id"]],
    profiles: [["repairs", "assigned"]],
  };
  for (const [source, key] of references[table] || []) {
    if (await db.collection(source).findOne({ [key]: id }, { session }))
      throw Error("Still in use");
  }
  if (table === "products")
    await db
      .collection("product_images")
      .deleteMany({ product_id: id }, { session });
}
export async function manage(key: string, id: string, data: FormData) {
  const user = await access(),
    m = Object.hasOwn(modules, key) ? modules[key] : null;
  if (!m || !user?.can(m.area) || !m.fields.length) redirect("/admin/login");
  const actor = user.profile.id,
    action = data.get("action");
  let failure = "";
  try {
    if (id) z.uuid().parse(id);
    if (m.table === "profiles" && actor === id) throw Error();
    const row: Document =
      action === "bulk" || action === "delete" ? {} : parse(m, data);
    if (m.table === "profiles" && action !== "delete") {
      const password = data.get("password");
      if (password || !id)
        row.passwordHash = await hashPassword(
          z.string().min(12).max(128).parse(password),
        );
    }
    const removed = await atomic(async (db, session) => {
      const collection = db.collection(m.table);
      const filter: Document = {};
      if (m.kind) filter.kind = m.kind;
      if (m.type) filter.product_type = m.type;
      if (action === "bulk") {
        if (m.table !== "products" || key === "inventory") throw Error();
        const ids = z
          .array(z.uuid())
          .min(1)
          .max(30)
          .parse(data.getAll("selected"));
        const records = await collection
          .find({ ...filter, id: { $in: ids } }, { session })
          .toArray();
        for (const old of records) {
          const patch = { active: false, updated_at: new Date().toISOString() };
          await collection.updateOne(
            { id: old.id },
            { $set: patch },
            { session },
          );
          await audit(db, session, actor, m.table, old, { ...old, ...patch });
        }
        return;
      }
      const old = id
        ? await collection.findOne({ ...filter, id }, { session })
        : null;
      if ((id && !old) || (!id && m.existing)) throw Error();
      if (action === "delete") {
        if (old?.variants?.length)
          throw Error("Archive tracked products instead");
        if (!old || (m.existing && key !== "media") || !data.has("confirm"))
          throw Error();
        await checkDeletion(db, session, m.table, id);
        await collection.deleteOne({ id }, { session });
        await audit(db, session, actor, m.table, old, null);
        return key === "media" ? old.path : undefined;
      }
      if (
        old &&
        m.table === "products" &&
        old.updated_at !== data.get("version")
      )
        throw Error("Changed concurrently");
      await linkRecords(db, session, row);
      const now = new Date().toISOString();
      const patch: Document = { ...row, updated_at: now };
      if (m.table === "products") {
        if (old?.variants?.length && old.product_type !== patch.product_type)
          throw Error("Cannot change type");
        patch.availability_status = old?.variants?.length
          ? old.availability_status
          : patch.availability_status || "Enquire for Availability";
      }
      if (m.table === "profiles") {
        patch.version = (old?.version || 0) + 1;
        patch.resetHash = null;
        patch.resetExpires = null;
      }
      const next = old
        ? { ...old, ...patch }
        : { ...patch, id: crypto.randomUUID(), created_at: now };
      if (old) await collection.updateOne({ id }, { $set: patch }, { session });
      else await collection.insertOne(next, { session });
      await audit(db, session, actor, m.table, old, next);
    });
    if (removed && !(await cleanup("media", [removed]))) failure = "cleanup";
  } catch (e) {
    failure =
      e instanceof z.ZodError || e instanceof SyntaxError ? "invalid" : "save";
  }
  revalidatePath("/", "layout");
  redirect("/admin/" + key + (failure ? "?error=" + failure : "?saved=1"));
}
