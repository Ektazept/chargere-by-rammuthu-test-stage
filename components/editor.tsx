import Link from "next/link";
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
import { asset, session } from "@/lib/db";
import { Copy, Upload } from "./upload";
export type Row = Record<string, string>;
const hints: Record<string, string> = {
  specifications: 'JSON object, e.g. {"Display":"OLED"}',
  id: "User UUID from Supabase Authentication",
  slug: "Lowercase letters, numbers and hyphens",
  stock_quantity: "Blank for untracked",
  confirmation: "Address and hours need confirmation",
  link: "Use https:// or a site path beginning with /",
  whatsapp: "International number or local mobile number",
  position: "Lower numbers appear first",
  permissions: "Applies to Staff only",
  image: "Choose an image from Media library",
  main_image: "Use Product gallery for additional photos",
};
export async function options(keys: string[]) {
  const db = await session();
  const entries = await Promise.all(
    keys
      .filter((k) => relations[k])
      .map(async (k) => {
        const ref = relations[k],
          m = modules[ref];
        let request = db
          .from(k === "assigned" ? "repair_staff" : m.table)
          .select("id,name")
          .order("name");
        if (m.kind) request = request.eq("kind", m.kind);
        const { data } = await request.throwOnError();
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
  const db = await session();
  const photos =
    section === "repairs" && Array.isArray(row.attachments)
      ? row.attachments
      : [];
  const urls = await Promise.all(
    photos.map(async (path) => {
      const { data, error } = await db.storage
        .from("repairs")
        .createSignedUrl(path, 300);
      if (error) throw error;
      return data.signedUrl;
    }),
  );
  const fields = m.fields.filter(
    (k) =>
      !(
        m.type === "accessories" &&
        ["ram", "storage", "condition", "colour"].includes(k)
      ) && !(m.type === "phones" && k === "compatibility"),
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
          <Copy url={asset(row.path)} />
        </div>
      )}
      {canUpload && fields.some((k) => k === "image" || k === "main_image") && (
        <div className="panel">
          <Upload />
        </div>
      )}
      <form className="panel stack" action={manage.bind(null, section, id)}>
        <input type="hidden" name="version" value={row.updated_at || ""} />
        <div className="tiles two">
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
              required: mandatory(m, k),
              defaultValue: value,
            };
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
              <label key={k}>
                {flags.includes(k) && (
                  <input
                    type="checkbox"
                    name={k}
                    defaultChecked={Boolean(value)}
                  />
                )}{" "}
                {label(k)} {props.required ? "*" : ""}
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
                  <textarea
                    {...props}
                    defaultValue={
                      k === "specifications"
                        ? JSON.stringify(value || {}, null, 2)
                        : value
                    }
                  />
                ) : (
                  <input
                    {...props}
                    readOnly={k === "id" && !!id}
                    type={numeric.includes(k) ? "number" : "text"}
                    min="0"
                    step={["stock_quantity", "position"].includes(k) ? 1 : 0.01}
                  />
                )}
                <small>{hints[k]}</small>
              </label>
            );
          })}
        </div>
        <button>Save changes</button>
      </form>
      {id && (!m.existing || section === "media") && (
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
