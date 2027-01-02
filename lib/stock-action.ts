"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { access } from "./access";
import { atomic, audit } from "./mongo";
import {
  locations,
  operations,
  totals,
  zero,
  variantName,
  type StockItem,
  type Operation,
} from "./stock";
import { conditions } from "./common";

class StockError extends Error {}
const text = z.string().trim().max(64).default("");
const input = z.object({
  product: z.uuid(),
  request: z.uuid(),
  version: z.string(),
  action: z.enum([
    "receive",
    "transfer",
    "sell",
    "hold",
    "release",
    "collect",
    "return",
    "remove",
  ]),
  location: z.enum(locations),
  destination: z.enum(locations).optional(),
  variant: z.union([z.uuid(), z.literal("new")]),
  quantity: z.coerce.number().int().min(1).max(1000).default(1),
  serials: z.string().max(10000).default(""),
  note: z.string().trim().max(160).default(""),
  storage: text,
  ram: text,
  colour: text,
  region: text,
  network: text,
  condition: z.enum([...conditions, ""]).default(""),
});
const states: Record<Operation, [string, string]> = {
  receive: ["new", "available"],
  transfer: ["available", "available"],
  sell: ["available", "sold"],
  return: ["sold", "available"],
  remove: ["available", "removed"],
  hold: ["available", "held"],
  release: ["held", "available"],
  collect: ["held", "sold"],
};
export async function moveStock(form: FormData) {
  const user = await access();
  if (!user?.can("products"))
    return { error: "Sign in with inventory access first." };
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return { error: "Check the quantity, location and variant fields." };
  const {
    product,
    request,
    version,
    action,
    location,
    destination,
    variant,
    note,
    ...values
  } = parsed.data;
  try {
    const saved = await atomic(async (db, session) => {
      const items = db.collection<StockItem>("products");
      const p = await items.findOne({ id: product }, { session });
      if (!p || p.updated_at !== version)
        throw new StockError(
          "Stock changed. Reload this page and check the counts before continuing.",
        );
      const variants = p.variants || [];
      if (!variants.length && p.stock_quantity)
        throw new StockError(
          "Reconcile the existing quantity before starting branch tracking.",
        );
      const tracked = p.product_type === "phones";
      const serials = values.serials
        .toUpperCase()
        .split(/[\s,;]+/)
        .filter(Boolean);
      if (
        tracked &&
        (!serials.length ||
          serials.length > 100 ||
          serials.some((s) => !/^([A-Z0-9-]{4,40})$/.test(s)) ||
          new Set(serials).size !== serials.length)
      )
        throw new StockError(
          "Enter one unique IMEI or serial per device, up to 100 devices.",
        );
      const quantity = tracked ? serials.length : values.quantity;
      if (action === "transfer" && (!destination || destination === location))
        throw new StockError("Choose a different destination.");
      if (
        location === "buffer" &&
        !["transfer", "receive", "return", "remove"].includes(action)
      )
        throw new StockError("Transfer buffer stock to a branch first.");
      if (!["receive", "transfer"].includes(action) && !note)
        throw new StockError(
          "Add the receipt, reservation reference or reason.",
        );
      let v = variants.find((x) => x.id === variant);
      if (variant === "new" && action === "receive") {
        const { storage, ram, colour, region, network, condition } = values;
        v = {
          id: crypto.randomUUID(),
          storage,
          ram,
          colour,
          region,
          network,
          condition,
          stock: zero(),
          held: zero(),
        };
        const label = variantName(v).toLowerCase();
        if (variants.some((x) => variantName(x).toLowerCase() === label))
          throw new StockError(
            "That option already exists. Select it from the list.",
          );
        variants.push(v);
      }
      if (!v) throw new StockError("Select a variant already in stock.");
      const target = action === "transfer" ? destination! : location;
      const movements = db.collection("movements");
      const binding = { product, variant: v.id, location, note };
      // A reservation or sale reference can only be consumed once per unit.
      if (["release", "collect", "return"].includes(action)) {
        const source = action === "return" ? ["sell", "collect"] : ["hold"];
        const consumed =
          action === "return" ? ["return"] : ["release", "collect"];
        const history = await movements
          .find(
            { ...binding, action: { $in: [...source, ...consumed] } },
            { session },
          )
          .toArray();
        if (
          history.reduce(
            (n, m) => n + (source.includes(m.action) ? 1 : -1) * m.quantity,
            0,
          ) < quantity
        )
          throw new StockError(
            "Check the original reference, branch and quantity.",
          );
      }
      if (["receive", "return"].includes(action)) v.stock[location] += quantity;
      else if (action === "hold") v.held[location] += quantity;
      else if (action === "release") v.held[location] -= quantity;
      else {
        v.stock[location] -= quantity;
        if (action === "transfer") v.stock[target] += quantity;
        if (action === "collect") v.held[location] -= quantity;
      }
      if (v.stock[location] < v.held[location] || v.held[location] < 0)
        throw new StockError(
          "Not enough available units here. Check reservations or transfer from the buffer.",
        );
      const now = new Date().toISOString();
      if (tracked) {
        const units = db.collection("units");
        const [from, status] = states[action];
        if (action === "receive")
          await units.insertMany(
            serials.map((serial) => ({
              id: crypto.randomUUID(),
              serial,
              product,
              variant: v.id,
              location,
              status,
              updated_at: now,
            })),
            { session },
          );
        else {
          const restriction = ["held", "sold"].includes(from)
            ? { reference: note }
            : {};
          const result = await units.updateMany(
            {
              serial: { $in: serials },
              product,
              variant: v.id,
              location,
              status: from,
              ...restriction,
            },
            {
              $set: {
                status,
                location: target,
                reference: note,
                updated_at: now,
              },
            },
            { session },
          );
          if (result.matchedCount !== quantity)
            throw new StockError(
              "A serial does not match this branch, variant, state or reference. No units were changed.",
            );
        }
      }
      const { pickup, total } = totals(variants);
      const patch = {
        variants,
        stock_quantity: total,
        availability_status:
          pickup === 0
            ? "Out of Stock"
            : pickup <= 3
              ? "Limited Stock"
              : "In Stock",
        updated_at: now,
      };
      await items.updateOne({ id: product }, { $set: patch }, { session });
      await movements.insertOne(
        {
          ...binding,
          id: request,
          action,
          destination: target,
          quantity,
          serials: tracked ? serials : [],
          actor: user.profile.id,
          staff: user.profile.name,
          option: variantName(v),
          created_at: now,
        },
        { session },
      );
      await audit(db, session, user.profile.id, "products", p, {
        ...p,
        ...patch,
      });
      return v.id;
    });
    revalidatePath("/", "layout");
    return { message: operations[action] + " saved.", variant: saved };
  } catch (e) {
    return {
      error:
        e instanceof StockError
          ? e.message
          : (e as { code?: number }).code === 11000
            ? "This device or movement was already recorded. Check the history."
            : "Could not confirm the movement. Check the history before retrying.",
    };
  }
}
