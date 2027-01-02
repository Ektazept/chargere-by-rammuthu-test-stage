"use client";
import { useState, useTransition } from "react";
import {
  ArrowRightLeft,
  PackagePlus,
  ShoppingBag,
  Bookmark,
  Undo2,
  ClipboardCheck,
  PackageMinus,
  BookmarkMinus,
} from "lucide-react";
import { moveStock } from "@/lib/stock-action";
import {
  locations,
  operations,
  storeNames,
  variantName,
  available,
  type StockItem,
  type Operation,
  type Place,
} from "@/lib/stock";
import { conditions, label } from "@/lib/common";
const icons = {
  receive: PackagePlus,
  sell: ShoppingBag,
  hold: Bookmark,
  transfer: ArrowRightLeft,
  release: BookmarkMinus,
  collect: ClipboardCheck,
  return: Undo2,
  remove: PackageMinus,
};
export function StockForm({ item }: { item: StockItem }) {
  const variants = item.variants || [],
    devices = item.product_type === "phones";
  const [action, choose] = useState<Operation>("receive"),
    [place, locate] = useState<Place>("ambalangoda"),
    [variant, select] = useState(variants[0]?.id || "new");
  const [status, set] = useState<{ message?: string; error?: string }>({});
  const [busy, start] = useTransition();
  const current = variants.find((v) => v.id === variant);
  const permitsBuffer = ["receive", "transfer", "remove", "return"].includes(
    action,
  );
  return (
    <section className="panel work">
      <h2>Update stock</h2>
      <div className="stock-actions">
        {(Object.keys(operations) as Operation[]).map((k) => {
          const Icon = icons[k];
          return (
            <button
              type="button"
              disabled={busy || (!variants.length && k !== "receive")}
              key={k}
              aria-pressed={action === k}
              onClick={() => {
                choose(k);
                set({});
                if (k !== "receive" && variant === "new")
                  select(variants[0]?.id);
                if (
                  !["receive", "transfer", "remove", "return"].includes(k) &&
                  place === "buffer"
                )
                  locate("ambalangoda");
              }}
            >
              <Icon />
              {operations[k]}
            </button>
          );
        })}
      </div>
      <form
        key={action + item.updated_at}
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          data.set("product", item.id);
          data.set("request", crypto.randomUUID());
          data.set("version", item.updated_at);
          data.set("action", action);
          start(async () => {
            try {
              const result = await moveStock(data);
              set(result);
              if (result.variant) select(result.variant);
            } catch {
              set({
                error: "Connection interrupted. Reload and check history.",
              });
            }
          });
        }}
      >
        <fieldset disabled={busy} className="stack">
          <label>
            Product option
            <select
              name="variant"
              value={variant}
              onChange={(e) => select(e.target.value)}
            >
              {variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {variantName(v)}
                </option>
              ))}
              {action === "receive" && (
                <option value="new">+ Add a new option</option>
              )}
            </select>
          </label>
          {variant === "new" && (
            <div className="tiles two">
              {["storage", "ram", "colour", "network", "region"].map((key) => (
                <label key={key}>
                  {key === "ram" ? "RAM" : label(key)}
                  <input
                    name={key}
                    maxLength={64}
                    defaultValue={
                      !variants.length
                        ? item[key as "storage" | "ram" | "colour"] || ""
                        : ""
                    }
                  />
                </label>
              ))}
              <label>
                Condition
                <select name="condition" defaultValue={item.condition || ""}>
                  <option value="">Not specified</option>
                  {conditions.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="tiles two">
            <label>
              {action === "transfer" ? "Move from" : "Location"}
              <select
                value={place}
                name="location"
                onChange={(e) => locate(e.target.value as Place)}
              >
                {locations
                  .filter((k) => permitsBuffer || k !== "buffer")
                  .map((k) => (
                    <option key={k} value={k}>
                      {storeNames[k]}
                    </option>
                  ))}
              </select>
            </label>
            {action === "transfer" && (
              <label>
                Move to
                <select name="destination" key={place}>
                  {locations
                    .filter((k) => k !== place)
                    .map((k) => (
                      <option key={k} value={k}>
                        {storeNames[k]}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
          {current && (
            <div className="info">
              {storeNames[place]} · {available(current, place)} available ·{" "}
              {current.held[place]} reserved
            </div>
          )}
          {devices ? (
            <label>
              IMEI or serial numbers
              <textarea
                name="serials"
                required
                maxLength={10000}
                placeholder="Scan or type one identifier per device"
              />
              <small>
                Use the same primary IMEI or serial throughout. Quantity is
                counted automatically.
              </small>
            </label>
          ) : (
            <label>
              Quantity
              <input
                name="quantity"
                type="number"
                min={1}
                max={1000}
                defaultValue={1}
                required
              />
            </label>
          )}
          <label>
            {action === "remove"
              ? "Reason for write-off"
              : action === "return"
                ? "Original sale reference"
                : action === "sell"
                  ? "Receipt number"
                  : action === "receive" || action === "transfer"
                    ? "Delivery note (optional)"
                    : "Reservation reference"}
            <input
              name="note"
              maxLength={160}
              required={action !== "receive" && action !== "transfer"}
            />
          </label>
          {action === "return" && (
            <small>
              Use the original branch and receipt. Only return inspected,
              resellable units to available stock.
            </small>
          )}
          {action === "hold" && (
            <small>
              Holds stay reserved until staff release them or complete pickup
              using the same reference.
            </small>
          )}
          <button type="submit">
            {busy ? "Saving…" : "Confirm " + operations[action].toLowerCase()}
          </button>
        </fieldset>
      </form>
      {status.error && (
        <p className="accent" role="alert">
          {status.error}
        </p>
      )}
      {status.message && (
        <div className="info" role="status">
          {status.message}
        </div>
      )}
    </section>
  );
}
