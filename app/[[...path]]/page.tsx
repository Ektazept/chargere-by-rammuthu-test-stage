import { notFound } from "next/navigation";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { blocks, base, product, asset, storeReady, type Query } from "@/lib/db";
import { chat, label } from "@/lib/common";
import { Listing, Detail } from "@/components/catalog";
import { Home, Branches, Picture } from "@/components/home";
import { Header, Logo } from "@/components/interactive";
import { Repair } from "@/components/repair";
export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Query>;
};
async function context(params: Props["params"]) {
  const path = (await params).path || [],
    [route = "home", slug] = path;
  const all = await blocks(),
    group = (kind: string) => all.filter((b) => b.kind === kind);
  const shop = ["phones", "accessories"].includes(route);
  const p = shop && slug ? await product(route, slug) : undefined;
  const b = slug
    ? group(route).find((b) => b.slug === slug)
    : group("pages").find((b) => b.slug === route);
  const seo = group("seo").find((b) => b.slug === route);
  const title =
    p?.seo_title ||
    b?.seo_title ||
    seo?.name ||
    p?.name ||
    b?.name ||
    label(route);
  const description =
    p?.seo_description ||
    b?.seo_description ||
    seo?.body ||
    p?.description ||
    b?.body ||
    group("settings")[0]?.body;
  const url = base + "/" + path.join("/");
  return { path, route, slug, all, group, shop, p, b, title, description, url };
}
export async function generateMetadata({ params }: Props) {
  const { title, description, url, p, b } = await context(params);
  const photo = p?.photo || b?.media?.path,
    images = [photo ? asset(photo) : base + "/hero.png"];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images },
    twitter: {
      card: "summary_large_image" as const,
      title,
      description,
      images,
    },
  };
}
export default async function Store({ params, searchParams }: Props) {
  const { path, route, slug, all, group, shop, p, b, title, url } =
    await context(params);
  const branches = group("branches"),
    nav = group("navigation"),
    footer = group("settings").find((s) => s.slug === "footer");
  const phone =
    footer?.whatsapp || branches[0]?.whatsapp || branches[0]?.phone || "";
  if (
    path.length > 2 ||
    (slug && !p && (!b || !["policies", "branches"].includes(route)))
  )
    notFound();
  const q = Object.fromEntries(
    Object.entries(await searchParams).filter(([, v]) => typeof v === "string"),
  );
  const connected = await storeReady();
  function body() {
    if (!path.length) return <Home all={all} phone={phone} />;
    if (p) return <Detail p={p} phone={phone} />;
    if (shop || route === "search")
      return (
        <Listing
          type={shop ? route : ""}
          q={q}
          categories={group("categories")}
          phone={phone}
        />
      );
    if (route === "branches")
      return (
        <>
          <h1>{b?.name || "Our branches"}</h1>
          <Branches list={b ? [b] : branches} />
        </>
      );
    if (route === "faq")
      return (
        <>
          <h1>Frequently asked questions</h1>
          {group("faq").map((f) => (
            <details className="panel" key={f.slug}>
              <summary>{f.name}</summary>
              <p>{f.body}</p>
            </details>
          ))}
        </>
      );
    if (route === "repairs") {
      const promo = group("homepage").find((s) => s.slug === "repairs");
      return (
        <>
          <h1>Repair enquiries</h1>
          <p>{promo?.body}</p>
          <a className="accent" href={chat(phone, "a device repair")}>
            Ask on WhatsApp →
          </a>
          <Repair
            branches={branches}
            issues={group("issues")}
            enabled={
              connected &&
              !!process.env.SUPABASE_SERVICE_ROLE_KEY &&
              !!branches.length &&
              !!group("issues").length
            }
          />
        </>
      );
    }
    if (b)
      return (
        <>
          <h1>{b.name}</h1>
          <Picture b={b} />
          <p>{b.body}</p>
          <a className="btn" href={chat(phone, b.name)}>
            Contact us
          </a>
          {route === "contact" && <Branches list={branches} />}
        </>
      );
    notFound();
  }
  const schemas: object[] = [
    ...branches.map((o) => ({
      "@type": "MobilePhoneStore",
      name: footer?.name + " " + o.name,
      address: o.address,
      telephone: o.phone,
    })),
    {
      "@type": "BreadcrumbList",
      itemListElement: ["Home", ...path].map((name, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: i === path.length ? title : name,
        item: base + "/" + path.slice(0, i).join("/"),
      })),
    },
  ];
  if (p)
    schemas.push({
      "@type": "Product",
      name: p.name,
      image: p.photo ? asset(p.photo) : undefined,
      description: p.description,
      offers:
        p.price != null
          ? { "@type": "Offer", price: p.price, priceCurrency: "LKR", url }
          : undefined,
    });
  return (
    <>
      <Header nav={nav} wa={chat(phone)} />
      <main className={path.length ? "wrap inner" : ""}>{body()}</main>
      <a className="bubble" aria-label="Chat on WhatsApp" href={chat(phone)}>
        <MessageCircle />
      </a>
      <footer>
        <div className="wrap tiles">
          <div>
            <Logo />
            <p>{footer?.body}</p>© {new Date().getFullYear()} {footer?.name}
          </div>
          <div className="stack">
            {nav.concat(group("social")).map((n) => (
              <Link key={n.kind + n.slug} href={n.link || "/"}>
                {n.name}
              </Link>
            ))}
            <Link href="/faq">FAQ</Link>
            <Link href="/contact">Contact</Link>
          </div>
          <div className="stack">
            {group("categories").map((c) => (
              <Link
                href={"/" + c.product_type + "?category=" + c.slug}
                key={c.slug}
              >
                {c.name}
              </Link>
            ))}
            {branches.map((o) => (
              <a key={o.slug} href={"tel:" + o.phone}>
                {o.name} · {o.phone}
              </a>
            ))}
          </div>
          <div className="stack">
            {group("policies").map((o) => (
              <Link key={o.slug} href={"/policies/" + o.slug}>
                {o.name}
              </Link>
            ))}
          </div>
        </div>
      </footer>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": schemas,
          }).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}
