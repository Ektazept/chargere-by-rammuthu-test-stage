"use client";
import Link from "@/components/admin-link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutGrid,
  Boxes,
  Store,
  BookOpen,
  Settings,
  Menu,
  X,
  ChevronRight,
} from "lucide-react";
import { Logo } from "./interactive";
const groups = [
  {
    name: "Daily tasks",
    icon: LayoutGrid,
    keys: ["overview", "inventory", "repairs"],
  },
  {
    name: "Catalogue",
    icon: Boxes,
    keys: [
      "products",
      "phones",
      "accessories",
      "gallery",
      "categories",
      "brands",
      "media",
    ],
  },
  { name: "Store", icon: Store, keys: ["branches", "issues", "delivery"] },
  {
    name: "Website",
    icon: BookOpen,
    keys: [
      "homepage",
      "pages",
      "navigation",
      "social",
      "faq",
      "testimonials",
      "policies",
      "seo",
    ],
  },
  {
    name: "Administration",
    icon: Settings,
    keys: ["settings", "profiles", "logs"],
  },
];
export function AdminShell({
  pages,
  children,
}: {
  pages: Record<string, string>;
  children: React.ReactNode;
}) {
  const path = usePathname();
  if (path === "/admin/login") return children;
  const current = path.split("/")[2] || "overview";
  return (
    <div className="admin">
      <AdminNav pages={pages} current={current} />
      <main>{children}</main>
    </div>
  );
}

function AdminNav({
  pages,
  current,
}: {
  pages: Record<string, string>;
  current: string;
}) {
  const [open, toggle] = useState(false),
    [term, set] = useState("");
  return (
    <aside className="staff-nav">
      <div className="between">
        <Logo />
        <button
          className="mobile"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          {open ? <X /> : <Menu />}Menu
        </button>
      </div>
      <div className={open ? "nav-open" : "nav-closed"}>
        <input
          type="search"
          value={term}
          onChange={(e) => set(e.target.value)}
          placeholder="Find a section"
          aria-label="Find a section"
        />
        {groups.map(({ name, keys, icon: Icon }) => {
          const list = keys.filter((k) =>
            pages[k]?.toLowerCase().includes(term.toLowerCase()),
          );
          return list.length ? (
            <div key={name}>
              <div className="group-title">
                <Icon size={16} />
                {name}
              </div>
              {list.map((k) => (
                <Link
                  aria-current={current === k ? "page" : undefined}
                  href={k === "overview" ? "/admin" : "/admin/" + k}
                  key={k}
                  onClick={() => {
                    toggle(false);
                    set("");
                  }}
                >
                  {pages[k]}
                  {current === k && <ChevronRight size={17} />}
                </Link>
              ))}
            </div>
          ) : null;
        })}
      </div>
    </aside>
  );
}
