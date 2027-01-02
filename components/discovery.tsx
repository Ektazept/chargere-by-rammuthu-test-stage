"use client";
import { useEffect, useState } from "react";
import type { PublicOption } from "@/lib/db";
import { chat } from "@/lib/common";
import { variantName } from "@/lib/stock";
import Link from "@/components/store-link";

type Results = {
  total: number;
  items: { name: string; model: string; href: string }[];
};
function useDiscovery(search: string) {
  const [response, set] = useState<{ query: string; result: Results }>();
  useEffect(() => {
    if (!search) return;
    const req = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/api/discovery?" + search, {
          signal: req.signal,
        });
        if (r.ok) set({ query: search, result: await r.json() });
      } catch {
        /* Keep ordinary form submission available when suggestions are offline. */
      }
    }, 280);
    return () => {
      clearTimeout(timer);
      req.abort();
    };
  }, [search]);
  return response?.query === search ? response.result : null;
}
export function Suggestions() {
  const [value, set] = useState("");
  const result = useDiscovery(
    value.trim().length >= 2 ? "q=" + encodeURIComponent(value) : "",
  );
  return (
    <div className="suggest">
      <input
        required
        name="q"
        maxLength={90}
        aria-label="Search products"
        placeholder="Search products"
        autoComplete="off"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
      {result?.items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          onClick={(e) => e.currentTarget.closest("dialog")?.close()}
        >
          {item.name} <small>{item.model}</small>
        </Link>
      ))}
    </div>
  );
}
export function FilterForm({
  type,
  total,
  children,
}: {
  type: string;
  total: number;
  children: React.ReactNode;
}) {
  const [search, set] = useState("");
  const result = useDiscovery(search);
  return (
    <form
      className="panel tiles"
      onChange={(e) => {
        const params = new URLSearchParams({ filters: "1", type });
        new FormData(e.currentTarget).forEach((v, k) => {
          if (v) params.set(k, String(v));
        });
        set(params.toString());
      }}
    >
      {children}
      <button type="submit" aria-live="polite">
        Show {result?.total ?? (search ? "" : total)} results
      </button>
    </form>
  );
}
const swatches: Record<string, string> = {
  "natural titanium": "#c1b6a6",
  "white titanium": "#eae8e3",
  "titanium black": "#383838",
  graphite: "#454852",
  "space gray": "#636569",
  midnight: "#1b2435",
};
export function Swatches({ options }: { options: PublicOption[] }) {
  return (
    <div className="row swatches">
      {[...new Set(options.map((v) => v.colour).filter(Boolean))].map((c) => (
        <small key={c}>
          <span
            style={{
              backgroundColor:
                swatches[c.toLowerCase()] || (/^[a-z]+$/i.test(c) ? c : "#ddd"),
            }}
          />
          {c}
        </small>
      ))}
    </div>
  );
}
export function Options({
  options,
  phone,
  name,
}: {
  options: PublicOption[];
  phone: string;
  name: string;
}) {
  const [selected, select] = useState(
    options.find((v) => v.ambalangoda + v.matara > 0)?.id,
  );
  const v = options.find((o) => o.id === selected) || options[0];
  return (
    <div className="stack option-box">
      <label>
        Choose an option
        <select value={v.id} onChange={(e) => select(e.target.value)}>
          {options.map((o) => (
            <option value={o.id} key={o.id}>
              {variantName(o)}
            </option>
          ))}
        </select>
      </label>
      <div aria-live="polite" className="row">
        <b>Ambalangoda · {v.ambalangoda}</b>
        <b>Matara · {v.matara}</b>
      </div>
      <Link className="btn" href={chat(phone, name + " " + variantName(v))}>
        Ask on WhatsApp
      </Link>
    </div>
  );
}
