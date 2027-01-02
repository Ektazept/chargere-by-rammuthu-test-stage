import Form from "next/form";
import { database } from "@/lib/mongo";
import type { Document } from "mongodb";
import Link from "@/components/admin-link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { asset, clean, pageNumber, type Query } from "@/lib/db";
import { label, statuses } from "@/lib/common";
import { modules } from "@/lib/modules";
import { manage } from "@/lib/manage";
import { Editor, options, type Row } from "./editor";
import { Pager } from "./catalog";
import { Upload } from "./upload";
import { z } from "zod";
export async function Overview({ can }: { can: (area: string) => boolean }) {
  const db = database();
  const cards: Record<string, string[]> = {
    "All products": ["products"],
    Published: ["products", "active", "true"],
    "Out of stock": ["products", "availability_status", "Out of Stock"],
    Featured: ["products", "featured", "true"],
    "Repair enquiries": ["repairs"],
    "New enquiries": ["repairs", "status", "New"],
    "Pending enquiries": ["repairs", "pending"],
    Branches: ["content", "kind", "branches"],
  };
  return (
    <>
      <div className="row quick">
        {can("products") && (
          <>
            <Link className="btn" href="/admin/inventory">
              Manage stock →
            </Link>
            <Link className="btn outline" href="/admin/products/new">
              + Add product
            </Link>
          </>
        )}
        {can("repairs") && (
          <Link className="btn outline" href="/admin/repairs?status=New">
            New repairs
          </Link>
        )}
      </div>
      <div className="tiles overview-counts">
        {await Promise.all(
          Object.entries(cards)
            .filter(([, v]) => can(v[0]))
            .map(async ([name, [table, key, value]]) => {
              const filter =
                key === "pending"
                  ? { status: { $nin: ["Completed", "Cancelled"] } }
                  : key
                    ? { [key]: value === "true" ? true : value }
                    : {};
              const count = await db.collection(table).countDocuments(filter);
              return (
                <Link
                  className="panel lift"
                  key={name}
                  href={"/admin/" + (table === "content" ? "branches" : table)}
                >
                  {name}
                  <h3>{count}</h3>
                </Link>
              );
            }),
        )}
      </div>
      {await Promise.all(
        ["products", "repairs", "branches"]
          .filter((k) => can(modules[k].area))
          .map(async (k) => {
            const m = modules[k];
            const data = await db
              .collection(m.table)
              .find(m.kind ? { kind: m.kind } : {})
              .sort(
                m.kind
                  ? { position: 1 }
                  : { [k === "products" ? "updated_at" : "created_at"]: -1 },
              )
              .limit(5)
              .toArray();
            return (
              <section key={k}>
                <h2>{k === "branches" ? "Branches" : "Recent " + k}</h2>
                {data.length
                  ? data.map((r) => (
                      <Link
                        className="panel between"
                        href={"/admin/" + k + "/" + r.id}
                        key={r.id}
                      >
                        {r.name}
                        <small>
                          {r.status || r.availability_status || r.address}
                        </small>
                      </Link>
                    ))
                  : "Nothing here yet."}
              </section>
            );
          }),
      )}
    </>
  );
}
export async function Manager({
  section,
  id,
  q,
  canUpload,
}: {
  section: string;
  id?: string;
  q: Query;
  canUpload: boolean;
}) {
  const m = modules[section],
    db = database(),
    table = m.table;
  const collection = db.collection(table),
    query: Document = {};
  if (m.kind) query.kind = m.kind;
  if (m.type) query.product_type = m.type;
  const projection = { _id: 0, passwordHash: 0, resetHash: 0, resetExpires: 0 };
  if (id) {
    if (
      !m.fields.length ||
      (id === "new" && m.existing) ||
      (id !== "new" && !z.uuid().safeParse(id).success)
    )
      notFound();
    const row =
      id === "new"
        ? {}
        : await collection.findOne<Row>({ ...query, id }, { projection });
    if (!row) notFound();
    return (
      <Editor
        row={row}
        section={section}
        id={id === "new" ? "" : id}
        canUpload={canUpload}
      />
    );
  }
  const bulk = table === "products" && section !== "inventory";
  const filters: Record<string, string[]> =
    table === "repairs"
      ? { status: statuses }
      : table === "products"
        ? { active: ["true", "false"], product_type: ["phones", "accessories"] }
        : table === "media"
          ? { mime: ["image/webp"] }
          : {};
  const branches =
    section === "repairs" ? (await options(["branch"])).branch : [];
  if (q.branch && branches.some((b) => b.id === q.branch))
    query.branch = q.branch;
  for (const k of Object.keys(filters))
    if (filters[k].includes(q[k]))
      query[k] =
        k === "active"
          ? q[k] === "true"
          : k === "product_type" && m.type
            ? m.type
            : q[k];
  if (q.record && table === "logs" && z.uuid().safeParse(q.record).success)
    query.record_id = q.record;
  const named = !["logs", "product_images"].includes(table);
  if (q.q && named) {
    const term = clean(q.q);
    if (z.uuid().safeParse(term).success) query.id = term;
    else
      query.$or = (
        table === "products"
          ? ["name", "sku", "model"]
          : table === "repairs"
            ? ["name", "phone", "model"]
            : ["name"]
      ).map((k) => ({ [k]: new RegExp(term, "i") }));
  }
  const sort =
    named && q.sort === "name"
      ? "name"
      : table === "products"
        ? "updated_at"
        : ["repairs", "logs", "media"].includes(table)
          ? "created_at"
          : m.kind || section === "gallery"
            ? "position"
            : "name";
  const start = (pageNumber(q.page) - 1) * 20;
  const [data, count] = await Promise.all([
    collection
      .find<Row>(query, { projection })
      .sort({ [sort]: sort.endsWith("_at") ? -1 : 1, id: 1 })
      .skip(start)
      .limit(20)
      .toArray(),
    collection.countDocuments(query),
  ]);
  return (
    <>
      {section === "media" && (
        <div className="panel">
          <Upload />
        </div>
      )}
      {section === "profiles" && (
        <p>
          Set an email and initial password for each new account. Clear Active
          to revoke access.
        </p>
      )}
      {section === "settings" && (
        <p>
          Edit footer to set the store description and primary WhatsApp number.
          Branch contacts are under Branches.
        </p>
      )}
      {section === "homepage" && (
        <p>
          Keep the reserved slugs hero, repairs and final. Additional entries
          appear as promotional cards.
        </p>
      )}
      <div className="between">
        {!m.existing && (
          <Link className="btn" href={"/admin/" + section + "/new"}>
            + Add new
          </Link>
        )}
        <span>{count} records</span>
      </div>
      {named && (
        <Form action="" className="panel tools">
          <input
            placeholder="Search"
            aria-label="Search"
            name="q"
            defaultValue={q.q}
          />
          {Object.entries(filters).map(([k, values]) => (
            <select name={k} key={k} defaultValue={q[k]} aria-label={k}>
              <option value="">{label(k)}</option>
              {values.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          ))}
          {branches.length > 0 && (
            <select name="branch" aria-label="Branch" defaultValue={q.branch}>
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <select name="sort" aria-label="Sort" defaultValue={q.sort}>
            <option value="">Default order</option>
            <option value="name">Name</option>
          </select>
          <button>Filter</button>
        </Form>
      )}
      <form action={manage.bind(null, section, "")}>
        {data.map((r: Row) => (
          <div
            key={r.id}
            className={
              table === "products" ? "panel product-record" : "panel between"
            }
          >
            {bulk && (
              <input
                aria-label={"Select " + r.name}
                type="checkbox"
                name="selected"
                value={r.id}
              />
            )}
            {section === "media" && (
              <Image src={asset(r.path)} width={90} height={70} alt={r.name} />
            )}
            {section === "logs" ? (
              <div>
                {r.area} · {r.action} · {r.before_value || "—"} →{" "}
                {r.after_value || "—"}
                <p>
                  Record {r.record_id} · {r.created_at} · {r.actor || "System"}
                </p>
              </div>
            ) : (
              <>
                <strong>{r.name || r.product_id}</strong>
                <span>
                  {r.status ||
                    r.role ||
                    r.availability_status ||
                    r.slug ||
                    r.mime ||
                    r.position}
                </span>
                {table === "products" && (
                  <span>
                    On hand {r.stock_quantity ?? "untracked"}{" "}
                    {r.stock_quantity != null && +r.stock_quantity <= 3
                      ? "· Low"
                      : ""}
                  </span>
                )}
                {"active" in r && (
                  <small className={r.active ? "badge" : "badge muted"}>
                    {r.active ? "Active" : "Archived"}
                  </small>
                )}
                {table === "products" && (
                  <Link className="accent" href={"/admin/inventory/" + r.id}>
                    Manage stock
                  </Link>
                )}
                <Link
                  className="accent"
                  href={"/admin/" + section + "/" + r.id}
                >
                  Open →
                </Link>
              </>
            )}
          </div>
        ))}
        {bulk && data.length > 0 && (
          <button name="action" value="bulk">
            Archive selected
          </button>
        )}
      </form>
      {!data.length && <p>No records found.</p>}
      <Pager total={count || 0} q={q} size={20} />
    </>
  );
}
