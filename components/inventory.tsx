import Form from "next/form";
import Link from "@/components/admin-link";
import { notFound } from "next/navigation";
import { MapPin, Warehouse, Boxes, Search } from "lucide-react";
import { database } from "@/lib/mongo";
import {
  locations,
  storeNames,
  operations,
  variantName,
  totals,
  available,
  type StockItem,
  type Operation,
  type Place,
} from "@/lib/stock";
import { clean, pageNumber, type Query } from "@/lib/db";
import { Pager } from "./catalog";
import { StockForm } from "./stock-form";

const fields = {
  _id: 0,
  id: 1,
  name: 1,
  sku: 1,
  storage: 1,
  ram: 1,
  colour: 1,
  condition: 1,
  variants: 1,
  product_type: 1,
  updated_at: 1,
  stock_quantity: 1,
  availability_status: 1,
  active: 1,
};
export async function Inventory({ id, q }: { id?: string; q: Query }) {
  const db = database(),
    products = db.collection<StockItem>("products");
  const term = clean(q.q || "");
  if (id) {
    const p = await products.findOne({ id }, { projection: fields });
    if (!p) notFound();
    const serial = term.toUpperCase();
    const historyFilter = {
      product: id,
      ...(serial ? { serials: serial } : {}),
    };
    const [moves, count, units] = await Promise.all([
      db
        .collection("movements")
        .find(historyFilter)
        .sort({ created_at: -1 })
        .skip((pageNumber(q.page) - 1) * 15)
        .limit(15)
        .toArray(),
      db.collection("movements").countDocuments(historyFilter),
      db
        .collection("units")
        .find({
          product: id,
          ...(serial ? { serial } : { status: { $in: ["available", "held"] } }),
        })
        .sort({ updated_at: -1 })
        .limit(100)
        .toArray(),
    ]);
    return (
      <>
        <div className="between">
          <Link className="accent" href="/admin/inventory">
            ← All stock
          </Link>
          <Link href={"/admin/products/" + id}>Edit product →</Link>
        </div>
        <h2>{p.name}</h2>
        <div className="stock-list">
          {p.variants?.length ? (
            p.variants.map((v) => (
              <div className="stock-row" key={v.id}>
                <b>{variantName(v)}</b>
                {locations.map((k) => (
                  <span key={k}>
                    <small>{storeNames[k]}</small>
                    {available(v, k)} available{" "}
                    {v.held[k] > 0 && " · " + v.held[k] + " held"}
                  </span>
                ))}
              </div>
            ))
          ) : (
            <div className="info">
              Receive your first delivery to track this product by location.
            </div>
          )}
        </div>
        <StockForm item={p} />
        {p.product_type === "phones" && (
          <>
            <h2>Device lookup</h2>
            <Form action="" className="row searchline">
              <input
                placeholder="Exact IMEI or serial"
                name="q"
                defaultValue={term}
              />
              <button>Find device</button>
              {serial && <Link href={"/admin/inventory/" + id}>Clear</Link>}
            </Form>
            <details className="panel" open={!!serial}>
              <summary>
                {serial
                  ? "Matching devices"
                  : "Devices on hand · most recent 100"}{" "}
                ({units.length})
              </summary>
              {units.map((u) => (
                <div className="line between" key={u.id}>
                  <code>{u.serial}</code>
                  {storeNames[u.location as Place]} · {u.status} {u.reference}
                </div>
              ))}
            </details>
          </>
        )}
        <h2>Stock history</h2>
        {moves.map((m) => (
          <article key={m.id} className="panel">
            <div className="between">
              <strong>
                {operations[m.action as Operation]} · {m.quantity}
              </strong>
              {storeNames[m.location as Place]}
              {m.action === "transfer" &&
                " → " + storeNames[m.destination as Place]}
            </div>
            {m.option} · {m.staff} ·{" "}
            {new Date(m.created_at).toLocaleString("en-GB", {
              timeZone: "Asia/Colombo",
            })}
            <p>{m.note}</p>
            {m.serials.length > 0 && (
              <details>
                <summary>Device identifiers</summary>
                {m.serials.join(", ")}
              </details>
            )}
          </article>
        ))}
        {!count && <p>No stock movements found.</p>}
        <Pager q={q} total={count} size={15} />
      </>
    );
  }
  const device = term
    ? await db.collection("units").findOne({ serial: term.toUpperCase() })
    : null;
  const query: Record<string, unknown> = {};
  if (term)
    query.$or = [
      ...["name", "sku", "model"].map((k) => ({ [k]: new RegExp(term, "i") })),
      ...(device ? [{ id: device.product }] : []),
    ];
  if (["phones", "accessories"].includes(q.type)) query.product_type = q.type;
  if (q.filter === "untracked") query.variants = { $exists: false };
  if (q.filter === "low")
    query.availability_status = { $in: ["Limited Stock", "Out of Stock"] };
  if (q.filter === "buffer") query["variants.stock.buffer"] = { $gt: 0 };
  const [items, count, summary] = await Promise.all([
    products
      .find(query, { projection: fields })
      .sort({ name: 1, id: 1 })
      .skip((pageNumber(q.page) - 1) * 20)
      .limit(20)
      .toArray(),
    products.countDocuments(query),
    products
      .aggregate([
        { $match: query },
        { $unwind: "$variants" },
        {
          $group: {
            _id: null,
            ...Object.fromEntries(
              locations.map((k) => [
                k,
                {
                  $sum: {
                    $subtract: ["$variants.stock." + k, "$variants.held." + k],
                  },
                },
              ]),
            ),
            reserved: {
              $sum: {
                $add: ["$variants.held.ambalangoda", "$variants.held.matara"],
              },
            },
          },
        },
      ])
      .toArray(),
  ]);
  const total = summary[0];
  return (
    <>
      <div className="between">
        <p>
          Receive deliveries, move stock and record sales. The shared buffer
          needs a transfer before pickup.
        </p>
        <Link href="/admin/products/new" className="btn">
          + Add product
        </Link>
      </div>
      <div className="stock-metrics">
        {[...locations, "reserved" as const].map((k) => (
          <div className="panel" key={k}>
            {k === "buffer" ? (
              <Warehouse />
            ) : k === "reserved" ? (
              <Boxes />
            ) : (
              <MapPin />
            )}
            <small>{k === "reserved" ? "Reserved" : storeNames[k]}</small>
            <strong>{total?.[k] || 0}</strong>
          </div>
        ))}
      </div>
      <Form action="" className="panel tools">
        <input
          placeholder="Product, SKU, IMEI or serial"
          aria-label="Find stock"
          name="q"
          defaultValue={q.q}
        />
        <select name="type" defaultValue={q.type} aria-label="Product type">
          <option value="">All products</option>
          <option value="phones">Phones & tablets</option>
          <option value="accessories">Accessories</option>
        </select>
        <select name="filter" defaultValue={q.filter} aria-label="Stock filter">
          <option value="">All stock levels</option>
          <option value="low">Low or out of stock</option>
          <option value="buffer">In shared buffer</option>
          <option value="untracked">Not yet counted</option>
        </select>
        <button>
          <Search />
          Search
        </button>
        <Link href="/admin/inventory">Clear</Link>
      </Form>
      {device && (
        <Link
          className="btn"
          href={
            "/admin/inventory/" +
            device.product +
            "?q=" +
            encodeURIComponent(device.serial)
          }
        >
          View device history · {device.status}
        </Link>
      )}
      <p>{count} products · Counts show available units after reservations.</p>
      <div className="stock-list">
        {items.map((p) => {
          const t = totals(p.variants || []);
          return (
            <Link
              className="stock-row"
              href={"/admin/inventory/" + p.id}
              key={p.id}
            >
              <div>
                <b>{p.name}</b>
                <small>
                  {p.sku || "No SKU"} ·{" "}
                  {p.variants?.length
                    ? p.availability_status
                    : "Not yet counted"}
                  {!p.active && " · Hidden"}
                </small>
              </div>
              {locations.map((k) => (
                <span key={k}>
                  <small>{storeNames[k]}</small>
                  <strong>{p.variants?.length ? t.free[k] : "—"}</strong>
                </span>
              ))}
              <b className="accent">
                {p.variants?.length ? "Manage" : "Receive"} →
              </b>
            </Link>
          );
        })}
      </div>
      {!count && <p>Try another model or clear the filters.</p>}
      <Pager q={q} total={count} size={20} />
    </>
  );
}
