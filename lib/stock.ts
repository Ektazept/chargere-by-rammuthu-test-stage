export const locations = ["ambalangoda", "matara", "buffer"] as const;
export type Place = (typeof locations)[number];
export const storeNames = {
  ambalangoda: "Ambalangoda",
  matara: "Matara",
  buffer: "Shared buffer",
};
export const operations = {
  receive: "Receive stock",
  transfer: "Transfer",
  sell: "Record sale",
  hold: "Reserve",
  release: "Release hold",
  collect: "Complete pickup",
  return: "Customer return",
  remove: "Write off",
};
export type Operation = keyof typeof operations;
export type Counts = Record<Place, number>;
export type Variant = {
  id: string;
  storage: string;
  ram: string;
  colour: string;
  region: string;
  network: string;
  condition: string;
  stock: Counts;
  held: Counts;
};
export const zero = (): Counts => ({ ambalangoda: 0, matara: 0, buffer: 0 });
export function variantName(v: Partial<Variant>) {
  return (
    [
      v.storage,
      v.ram && v.ram + " RAM",
      v.colour,
      v.region,
      v.network,
      v.condition,
    ]
      .filter(Boolean)
      .join(" · ") || "Standard"
  );
}
export function available(v: Variant, key: Place) {
  return v.stock[key] - v.held[key];
}
export function totals(list: Variant[]) {
  const free = zero(),
    held = zero();
  for (const variant of list)
    for (const place of locations) {
      free[place] += available(variant, place);
      held[place] += variant.held[place];
    }
  const pickup = free.ambalangoda + free.matara;
  const reserved = held.ambalangoda + held.matara;
  return {
    free,
    held,
    pickup,
    reserved,
    total: pickup + free.buffer + reserved,
  };
}
export type StockItem = {
  id: string;
  name: string;
  sku?: string;
  variants?: Variant[];
  product_type: string;
  storage?: string;
  ram?: string;
  colour?: string;
  condition?: string;
  stock_quantity?: number;
  updated_at: string;
  main_image?: string;
  active: boolean;
  availability_status: string;
};
