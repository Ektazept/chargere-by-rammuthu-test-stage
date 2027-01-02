import "server-only";
import {
  MongoClient,
  type Db,
  type ClientSession,
  type Document,
} from "mongodb";
import { createHash, randomBytes } from "node:crypto";

const state = globalThis as typeof globalThis & { storeMongo?: MongoClient };
export const ready = Boolean(process.env.MONGODB_URI?.trim());
export function database() {
  if (!ready) throw Error("Set MONGODB_URI before accessing the database");
  state.storeMongo ??= new MongoClient(process.env.MONGODB_URI!.trim(), {
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 15,
  });
  return state.storeMongo.db(process.env.MONGODB_DB?.trim() || undefined);
}
export const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export async function admit(scope: string, limit: number, seconds = 3600) {
  const period = seconds * 1000,
    now = Date.now();
  const id = digest(scope) + ":" + Math.floor(now / period);
  const record = await database()
    .collection("limits")
    .findOneAndUpdate(
      { id },
      { $inc: { hits: 1 }, $setOnInsert: { expires: new Date(now + period) } },
      { upsert: true, returnDocument: "after" },
    );
  return Boolean(record && record.hits <= limit);
}
export async function atomic<T>(
  run: (db: Db, session: ClientSession) => Promise<T>,
) {
  const db = database();
  return db.client.withSession((session) =>
    session.withTransaction(() => run(db, session)),
  );
}
export async function audit(
  db: Db,
  session: ClientSession,
  actor: string,
  area: string,
  before: Document | null,
  after: Document | null,
) {
  const field =
    area === "products"
      ? "stock_quantity"
      : area === "repairs"
        ? "status"
        : "active";
  const value = (doc: Document | null) =>
    doc?.[field] == null ? null : String(doc[field]);
  await db.collection("logs").insertOne(
    {
      id: crypto.randomUUID(),
      area,
      actor,
      record_id: after?.id ?? before?.id,
      created_at: new Date().toISOString(),
      action: !before ? "INSERT" : !after ? "DELETE" : "UPDATE",
      before_value: value(before),
      after_value: value(after),
    },
    { session },
  );
}
