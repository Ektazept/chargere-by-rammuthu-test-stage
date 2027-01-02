import { Specs } from "./specs";
import Link from "@/components/admin-link";
import Image from "next/image";
import { manage } from "@/lib/manage";
import {
  modules,
  numeric,
  long,
  choices,
  flags,
  relations,
  mandatory,
} from "@/lib/modules";
import { label } from "@/lib/common";
import { database } from "@/lib/mongo";
import { asset, base } from "@/lib/db";
import { Copy, Upload } from "./upload";
export type Row = Record<string, string>;
const names: Record<string, string> = {
  sku: "SKU / product code",
  slug: "Web address ending",
  brand_id: "Brand",
  product_id: "Product",
  category_id: "Category",
  price: "Selling price (LKR)",
  price_visibility: "Show price online",
  previous_price: "Previous price (LKR)",
  featured: "Feature on homepage",
  active: "Active",
  ram: "RAM",
  os: "Operating system",
  seo_title: "Search result title",
  seo_description: "Search result description",
  body: "Text",
  notes: "Staff notes (private)",
  assigned: "Assigned to",
  confirmation: "Needs owner confirmation",
  position: "Display order",
  diagnostic_fee: "Diagnostic fee (LKR)",
  quotation: "Quote (LKR)",
  returns: "Return window",
  availability_status: "Availability before first stock count",
};
const groups: Record<string, string> = {
  name: "Basic details",
  price: "Pricing & availability",
  storage: "Product features",
  warranty_provider: "Warranty & returns",
  main_image: "Photos & publishing",
  seo_title: "Search engines",
};
const hints: Record<string, string> = {
  slug: "Generated from the name if left blank. Keep existing links unchanged.",

  confirmation: "Address and hours need confirmation",
  link: "Use https:// or a site path beginning with /",
  whatsapp: "International number or local mobile number",
  position: "Lower numbers appear first",
  permissions: "Applies to Staff only",
  image: "Choose an image from Media library",
  main_image: "Use Product gallery for additional photos",
};
export async function options(keys: string[]) {
  const db = database();
  const entries = await Promise.all(
    keys
      .filter((k) => relations[k])
      .map(async (k) => {
        const ref = relations[k],
          m = modules[ref];
        const filter =
          k === "assigned"
            ? {
                active: true,
                $or: [
                  { role: { $in: ["Super Admin", "Admin"] } },
                  { permissions: "repairs" },
                ],
              }
            : m.kind
              ? { kind: m.kind }
              : {};
        const data = await db
          .collection(m.table)
          .find<{ id: string; name: string }>(filter, {
            projection: { _id: 0, id: 1, name: 1 },
          })
          .sort({ name: 1 })
          .toArray();
        return [k, data] as const;
      }),
  );
  return Object.fromEntries(entries) as Record<
    string,
    { id: string; name: string }[]
  >;
}
export async function Editor({
  section,
  id,
  row,
  canUpload,
}: {
  section: string;
  id: string;
  row: Row;
  canUpload: boolean;
}) {
  const m = modules[section],
    references = await options(
      section === "repairs" ? [...m.fields, "branch", "issue"] : m.fields,
    );

  const photos =
    section === "repairs" && Array.isArray(row.attachments)
      ? row.attachments
      : [];
  const urls = photos.map((file) => "/api/files/repairs/" + file);
  const fields = m.fields.filter(
    (k) =>
      !(k === "availability_status" && row.variants) &&
      !(
        m.type === "accessories" &&
        ["ram", "storage", "condition", "colour"].includes(k)
      ) &&
      !(m.type === "phones" && k === "compatibility"),
  );
  return (
    <>
      <Link className="accent" href={"/admin/" + section}>
        ← Back to list
      </Link>
      {section === "repairs" && (
        <div className="panel">
          {[
            "id",
            "created_at",
            "name",
            "phone",
            "email",
            "brand",
            "model",
            "issue",
            "description",
            "branch",
            "contact",
            "notification",
          ].map((k) => (
            <p key={k}>
              <b>{label(k)} </b>
              {references[k]?.find((o) => o.id === row[k])?.name || row[k]}
            </p>
          ))}
          <div className="row">
            {urls.map((url, i) => (
              <a key={i} href={url} target="_blank" rel="noreferrer">
                Private photo {i + 1} ↗
              </a>
            ))}
          </div>
        </div>
      )}
      {section === "media" && (
        <div className="panel">
          <Image
            src={asset(row.path)}
            width={240}
            height={180}
            alt={row.name}
          />
          <p>
            {row.mime} · {row.bytes} bytes · {row.created_at}
          </p>
          <Copy url={base + asset(row.path)} />
        </div>
      )}
      {canUpload && fields.some((k) => k === "image" || k === "main_image") && (
        <div className="panel">
          <Upload
            initial={
              section === "branches"
                ? "branches"
                : section === "homepage"
                  ? "banners"
                  : section === "gallery"
                    ? "gallery"
                    : "products"
            }
          />
        </div>
      )}
      {m.table === "products" && (
        <div className="info">
          {id ? (
            <Link href={"/admin/inventory/" + id}>
              Manage stock and device options →
            </Link>
          ) : (
            "Save your product first. Then open Branch inventory to receive stock."
          )}
        </div>
      )}
      <form className="panel stack" action={manage.bind(null, section, id)}>
        <input type="hidden" name="version" value={row.updated_at || ""} />
        <div className="tiles two">
          {section === "profiles" && (
            <label>
              {id
                ? "New password (leave blank to keep current)"
                : "Initial password"}
              <input
                type="password"
                autoComplete="new-password"
                name="password"
                minLength={12}
                maxLength={128}
                required={!id}
              />
            </label>
          )}
          {fields.map((k) => {
            const value =
              row[k] ??
              (k === "product_type"
                ? m.type
                : k === "position"
                  ? 0
                  : k === "availability_status"
                    ? "Enquire for Availability"
                    : "");
            const props = {
              name: k,
              required: k !== "slug" && mandatory(m, k),
              defaultValue: value,
            };
            if (k === "specifications")
              return (
                <Specs
                  key={k}
                  initial={(row[k] || {}) as Record<string, string>}
                />
              );
            if (k === "permissions")
              return (
                <fieldset key={k}>
                  <legend>Staff permissions</legend>
                  {choices.permissions.map((v) => (
                    <label key={v}>
                      <input
                        type="checkbox"
                        name={k}
                        value={v}
                        defaultChecked={row[k]?.includes(v)}
                      />
                      {label(v)}
                    </label>
                  ))}
                </fieldset>
              );
            return (
              <div key={k} className={groups[k] ? "group-start" : ""}>
                {groups[k] && <h3>{groups[k]}</h3>}
                <label>
                  {flags.includes(k) && (
                    <input
                      type="checkbox"
                      name={k}
                      defaultChecked={Boolean(value)}
                    />
                  )}{" "}
                  {k === "active" && m.table !== "profiles"
                    ? "Publish online"
                    : names[k] || label(k)}{" "}
                  {props.required ? "*" : ""}
                  {flags.includes(k) ? null : choices[k] || references[k] ? (
                    <select {...props}>
                      <option value="">Select…</option>
                      {(k === "product_type" && m.type
                        ? [m.type]
                        : choices[k]
                      )?.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                      {references[k]?.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  ) : long.includes(k) ? (
                    <textarea {...props} />
                  ) : (
                    <input
                      {...props}
                      readOnly={k === "id" && !!id}
                      type={numeric.includes(k) ? "number" : "text"}
                      min="0"
                      step={
                        ["stock_quantity", "position"].includes(k) ? 1 : 0.01
                      }
                    />
                  )}
                  {hints[k] && <small>{hints[k]}</small>}
                </label>
              </div>
            );
          })}
        </div>
        <button>Save changes</button>
      </form>
      {id && !row.variants && (!m.existing || section === "media") && (
        <details className="panel">
          <summary>Delete permanently</summary>
          <form action={manage.bind(null, section, id)} className="row">
            <label>
              <input type="checkbox" required name="confirm" /> Confirm deletion
              of this record
            </label>
            <button name="action" value="delete">
              Delete
            </button>
          </form>
        </details>
      )}
      {id && (
        <Link className="accent" href={"/admin/logs?record=" + id}>
          Activity history →
        </Link>
      )}
    </>
  );
}
