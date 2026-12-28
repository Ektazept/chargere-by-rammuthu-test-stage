import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { asset, clean, pageNumber, session, type Query } from "@/lib/db";
import { label, statuses } from "@/lib/common";
import { modules } from "@/lib/modules";
import { manage } from "@/lib/manage";
import { Editor, options, type Row } from "./editor";
import { Pager } from "./catalog";
import { Upload } from "./upload";
import { z } from "zod";
export async function Overview({ can }: { can: (area: string) => boolean }) {
  const db = await session();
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
      <div className="tiles">
        {await Promise.all(
          Object.entries(cards)
            .filter(([, v]) => can(v[0]))
            .map(async ([name, [table, key, value]]) => {
              let query = db
                .from(table)
                .select("id", { head: true, count: "exact" });
              if (key === "pending")
                query = query.not("status", "in", "(Completed,Cancelled)");
              else if (key) query = query.eq(key, value);
              const { count } = await query.throwOnError();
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
            let query = db.from(m.table).select("*").limit(5);
            if (m.kind) query = query.eq("kind", m.kind);
            else
              query = query.order(
                k === "products" ? "updated_at" : "created_at",
                { ascending: false },
              );
            const { data } = await query.throwOnError();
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
    db = await session(),
    table = m.table;
  let query = db.from(table).select("*", { count: "exact" });
  if (m.kind) query = query.eq("kind", m.kind);
  if (m.type) query = query.eq("product_type", m.type);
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
        : (await query.eq("id", id).maybeSingle().throwOnError()).data;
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
    query = query.eq("branch", q.branch);
  for (const k of Object.keys(filters))
    if (filters[k].includes(q[k])) query = query.eq(k, q[k]);
  if (q.record && table === "logs" && z.uuid().safeParse(q.record).success)
    query = query.eq("record_id", q.record);
  const named = !["logs", "product_images"].includes(table);
  if (q.q && named) {
    const term = clean(q.q);
    if (z.uuid().safeParse(term).success) query = query.eq("id", term);
    else
      query = query.or(
        (table === "products"
          ? ["name", "sku", "model"]
          : table === "repairs"
            ? ["name", "phone", "model"]
            : ["name"]
        )
          .map((k) => k + ".ilike.%" + term + "%")
          .join(","),
      );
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
  const { data, count } = await query
    .order(sort, { ascending: !sort.endsWith("_at") })
    .order("id")
    .range(start, start + 19)
    .throwOnError();
  return (
    <>
      {section === "media" && (
        <div className="panel">
          <Upload />
        </div>
      )}
      {section === "profiles" && (
        <p>
          Create the account in Supabase Auth first. Add its UUID here to grant
          access. Disable access by clearing Active.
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
        <form className="tiles">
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
        </form>
      )}
      <form action={manage.bind(null, section, "")}>
        {data.map((r: Row) => (
          <div key={r.id} className="panel between">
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
                    Stock {r.stock_quantity ?? "untracked"}{" "}
                    {r.stock_quantity != null && +r.stock_quantity <= 3
                      ? "· Low"
                      : ""}
                  </span>
                )}
                {"active" in r && (
                  <small>{r.active ? "Active" : "Archived"}</small>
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
