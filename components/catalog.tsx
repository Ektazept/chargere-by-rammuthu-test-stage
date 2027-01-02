import { Swatches, Options, FilterForm } from "./discovery";
import { CategoryArt } from "./category-art";
import Link from "@/components/store-link";
import Image from "next/image";
import {
  asset,
  catalog,
  facets as loadFacets,
  pageNumber,
  type Block,
  type Product,
  type Query,
} from "@/lib/db";
import { availability, conditions, chat, label, money } from "@/lib/common";
import { Gallery, Reveal } from "./interactive";
export function Pager({
  q,
  total,
  size = 12,
}: {
  q: Query;
  total: number;
  size?: number;
}) {
  const page = pageNumber(q.page);
  const link = (n: number) =>
    "?" + new URLSearchParams({ ...q, page: String(n) });
  return (
    <div className="row">
      {page > 1 && <Link href={link(page - 1)}>← Previous</Link>}
      {total > size && <span>Page {page}</span>}
      {total > page * size && <Link href={link(page + 1)}>Next →</Link>}
    </div>
  );
}
function Summary({
  p,
  phone,
  detail = false,
}: {
  p: Product;
  phone: string;
  detail?: boolean;
}) {
  return (
    <>
      <p>
        {(p.variants?.length
          ? [p.brand]
          : [p.brand, p.storage, p.ram && p.ram + " RAM", p.condition]
        )
          .filter(Boolean)
          .join(" · ")}
      </p>
      {!!p.variants?.length && <Swatches options={p.variants} />}
      <div className="price-line">
        <strong>{money(p.price)}</strong>{" "}
        {p.previous_price != null && <del>{money(p.previous_price)}</del>}
      </div>
      <p>{p.availability_status}</p>
      {detail && (
        <div className="row trust">
          {[
            p.warranty_provider && p.warranty_provider + " warranty",
            p.warranty_information,
            p.invoice,
            p.returns,
          ]
            .filter(Boolean)
            .map((s, i) => (
              <small key={i}>{s}</small>
            ))}
        </div>
      )}
      {detail && p.variants?.length ? (
        <Options options={p.variants} name={p.name} phone={phone} />
      ) : (
        <Link
          className="btn"
          href={chat(
            phone,
            [p.name, p.storage, p.colour].filter(Boolean).join(" "),
          )}
        >
          Ask on WhatsApp
        </Link>
      )}
    </>
  );
}
export function Cards({ items, phone }: { items: Product[]; phone: string }) {
  return items.length ? (
    <div className="tiles product-cards">
      {items.map((p) => (
        <Reveal key={p.id}>
          <article className="panel lift">
            <Link href={"/" + p.product_type + "/" + p.slug}>
              {p.photo ? (
                <div className="product-photo-frame">
                  <Image
                    src={asset(p.photo)}
                    width={400}
                    height={400}
                    className="photo"
                    alt={p.name}
                  />
                </div>
              ) : (
                <CategoryArt slug={p.category} illustration />
              )}
              <h3>{p.name}</h3>
              <small>View details →</small>
            </Link>
            <Summary p={p} phone={phone} />
          </article>
        </Reveal>
      ))}
    </div>
  ) : (
    <div className="panel">
      No matching products yet.{" "}
      <Link className="accent" href={chat(phone)}>
        Ask about availability →
      </Link>
    </div>
  );
}
export async function Listing({
  type,
  q,
  categories,
  phone,
}: {
  type: string;
  q: Query;
  categories: Block[];
  phone: string;
}) {
  const [{ items, total }, facets] = await Promise.all([
    catalog(type, q),
    loadFacets(),
  ]);
  const values = (k: string) =>
    Array.from(
      new Set(
        facets
          .filter((f) => !type || type === f.product_type)
          .map((f) => f[k])
          .filter(Boolean),
      ),
    );
  function select(k: string, opts: string[]) {
    return (
      <select name={k} aria-label={label(k)} defaultValue={q[k]}>
        <option value="">{label(k)}</option>
        {opts.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  }
  return (
    <>
      <h1>{label(type || "Search")}</h1>
      <FilterForm key={JSON.stringify(q)} type={type} total={total}>
        <input
          name="q"
          aria-label="Search"
          placeholder="Name, model, brand, SKU"
          defaultValue={q.q}
        />
        <select aria-label="Category" name="category" defaultValue={q.category}>
          <option value="">Category</option>
          {categories
            .filter((c) => !type || c.product_type === type)
            .map((c) => (
              <option value={c.slug} key={c.slug}>
                {c.name}
              </option>
            ))}
        </select>
        {select("brand", values("brand"))}
        {type !== "accessories" && (
          <>
            {select("storage", values("storage"))}
            {select("condition", conditions)}
            {["ram", "colour", "network", "region", "os", "chipset", "battery"]
              .filter((k) => values(k).length)
              .map((k) => (
                <div key={k}>{select(k, values(k))}</div>
              ))}
          </>
        )}
        {select("availability_status", availability)}
        {["min", "max"].map((k) => (
          <input
            key={k}
            type="number"
            min="0"
            name={k}
            aria-label={k + " price"}
            placeholder={label(k) + " LKR"}
            defaultValue={q[k]}
          />
        ))}
        {select("sort", ["Lowest", "Highest"])}

        <Link className="btn outline" href={"/" + (type || "search")}>
          Clear
        </Link>
      </FilterForm>
      <p>{total} results</p>
      <Cards items={items} phone={phone} />
      <Pager q={q} total={total} />
    </>
  );
}
export async function Detail({ p, phone }: { p: Product; phone: string }) {
  const related = (
    await catalog(p.product_type, p.brand ? { brand: p.brand } : {}, 5)
  ).items
    .filter((x) => x.id !== p.id)
    .slice(0, 4);
  return (
    <>
      <Link href={"/" + p.product_type}>← {label(p.product_type)}</Link>
      <section className="tiles two">
        {!p.photo && !p.gallery.length && (
          <CategoryArt slug={p.category} illustration />
        )}
        <Gallery
          photos={[...new Set([p.photo, ...p.gallery].filter(Boolean))].map(
            asset,
          )}
          name={p.name}
        />
        <div>
          <h1>{p.name}</h1>
          <Summary p={p} phone={phone} detail />
          <p>
            Updated {new Date(p.updated_at).toLocaleDateString("en-GB")} ·
            Confirm before visiting.
          </p>
          <p>{p.description}</p>
          {Object.entries({
            model: p.model,
            colour: p.colour,
            compatibility: p.compatibility,
            os: p.os,
            chipset: p.chipset,
            battery: p.battery,
            network: p.network,
            ...p.specifications,
          }).map(
            ([k, v]) =>
              v && (
                <p key={k}>
                  <b>{label(k)}</b> {String(v)}
                </p>
              ),
          )}
        </div>
      </section>
      {related.length > 0 && (
        <>
          <h2>Related products</h2>
          <Cards items={related} phone={phone} />
        </>
      )}
    </>
  );
}
