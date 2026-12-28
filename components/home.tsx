import Image from "next/image";
import Link from "next/link";
import {
  MapPin,
  ArrowRight,
  ArrowUpRight,
  MessageCircle,
  Truck,
  Wrench,
  Smartphone,
  Headphones,
} from "lucide-react";
import { asset, catalog, type Block } from "@/lib/db";
import { chat, number, label } from "@/lib/common";
import { Reveal } from "./interactive";
import { Cards } from "./catalog";
export function Picture({ b }: { b: Block }) {
  return (
    b.media && (
      <Image width={650} height={350} src={asset(b.media.path)} alt={b.name} />
    )
  );
}
export function Branches({ list }: { list: Block[] }) {
  return (
    <div className="tiles two">
      {list.map((b) => (
        <article className="panel" key={b.slug}>
          <Picture b={b} />
          <Link href={"/branches/" + b.slug}>
            <h3>
              <MapPin className="inline accent" /> {b.name} ↗
            </h3>
          </Link>
          <p>{b.body}</p>
          <p>{b.address}</p>
          <p>{b.hours || "Call to confirm opening hours."}</p>
          {b.confirmation && (
            <small>Address and hours pending owner confirmation.</small>
          )}
          <p className="row">
            {[b.phone, b.alternate].map(
              (n) =>
                n && (
                  <a key={n} href={"tel:+" + number(n)}>
                    Call {n}
                  </a>
                ),
            )}
          </p>
          <div className="row">
            <a className="btn" href={chat(b.whatsapp || b.phone || "")}>
              WhatsApp
            </a>
            <a
              className="accent"
              href={
                b.link ||
                "https://www.google.com/maps/dir/?api=1&destination=" +
                  encodeURIComponent(b.coordinates || b.address || b.name)
              }
            >
              Directions ↗
            </a>
          </div>
        </article>
      ))}
    </div>
  );
}
export async function Home({ all, phone }: { all: Block[]; phone: string }) {
  const group = (kind: string) => all.filter((b) => b.kind === kind);
  const sections = group("homepage"),
    hero = sections.find((b) => b.slug === "hero");
  const types = ["phones", "accessories"],
    featured = await Promise.all(
      types.map((t) => catalog(t, { featured: "true" }, 4)),
    );
  const promos = [
    ...sections.filter((s) => !["hero", "final"].includes(s.slug)),
    ...group("delivery"),
  ].sort((a, b) => a.position - b.position);
  const final = sections.find((b) => b.slug === "final");
  const actions = (
    <div className="row">
      <Link className="btn" href="/phones">
        Explore Phones <ArrowRight />
      </Link>
      <a className="btn glass" href={chat(phone)}>
        <MessageCircle /> Chat on WhatsApp
      </a>
    </div>
  );
  return (
    <>
      {hero && (
        <div className="hero">
          <Image
            src={hero.media ? asset(hero.media.path) : "/hero.png"}
            fill
            preload
            sizes="(max-width:760px) 100vw,65vw"
            alt="Smartphones"
          />
          <div className="wrap">
            <Reveal>
              <div className="eyebrow">
                <i /> THE චාජරේ BY RAMMUTHU
              </div>
              <h1>
                {hero.name.endsWith("starts here.") ? (
                  <>
                    {hero.name.slice(0, -12)}
                    <em>starts here.</em>
                  </>
                ) : (
                  hero.name
                )}
              </h1>
              <p>{hero.body}</p>
              {actions}
            </Reveal>
          </div>
        </div>
      )}
      <div className="strip">
        <div className="wrap">
          {[MapPin, Smartphone, Wrench, Truck, Headphones].map((Icon, i) => (
            <Link
              key={i}
              href={
                [
                  "/branches",
                  "/phones",
                  "/repairs",
                  "/policies/delivery",
                  chat(phone),
                ][i]
              }
            >
              <Icon />
              {
                [
                  "Our branches",
                  "Phones & accessories",
                  "Repair enquiries",
                  "Islandwide delivery",
                  "WhatsApp support",
                ][i]
              }
            </Link>
          ))}
        </div>
      </div>
      <div className="wrap">
        <section>
          <div className="between">
            <h2>Shop by category</h2>
            <Link className="accent" href="/search">
              View all <ArrowRight className="inline" />
            </Link>
          </div>
          <div className="cats">
            {group("categories").map((b) => {
              const x = [
                "iphones",
                "android",
                "accessories",
                "audio",
                "tablets",
              ].indexOf(b.slug);
              return (
                <Link
                  className="cat lift"
                  key={b.slug}
                  href={"/" + b.product_type + "?category=" + b.slug}
                >
                  {b.media ? (
                    <Picture b={b} />
                  ) : x >= 0 ? (
                    <span
                      style={{
                        backgroundPosition:
                          [0, 24.5, 47.8, 73, 99][x] + "% center",
                      }}
                    />
                  ) : (
                    <Smartphone />
                  )}
                  {b.name}
                  <ArrowUpRight />
                </Link>
              );
            })}
          </div>
        </section>
        {types.map((t, i) => (
          <section key={t}>
            <div className="between">
              <h2>Featured {t}</h2>
              <Link className="accent" href={"/" + t}>
                View all {label(t)} →
              </Link>
            </div>
            <Cards items={featured[i].items} phone={phone} />
          </section>
        ))}
        <Reveal>
          <section className="tiles">
            {promos.map((b) => (
              <article className="panel" key={b.kind + b.slug}>
                <Picture b={b} />
                <h3>{b.name}</h3>
                <p>{b.body}</p>
                <Link
                  className="accent"
                  href={
                    b.link ||
                    (b.slug === "repairs"
                      ? "/repairs"
                      : b.kind === "delivery"
                        ? chat(phone, "islandwide delivery")
                        : "/about")
                  }
                >
                  {b.slug === "repairs"
                    ? "Ask about a repair"
                    : b.kind === "delivery"
                      ? "Ask on WhatsApp"
                      : "Learn more"}{" "}
                  →
                </Link>
              </article>
            ))}
          </section>
        </Reveal>
        <section>
          <h2>Visit our branches</h2>
          <Branches list={group("branches")} />
        </section>
        {group("testimonials").map((b) => (
          <blockquote className="panel" key={b.slug}>
            {b.body} — {b.name}
          </blockquote>
        ))}
        <section className="tiles two">
          {group("social").map((b) => (
            <a key={b.slug} className="panel between lift" href={b.link}>
              <strong>{b.name}</strong>
              {b.body} ↗
            </a>
          ))}
        </section>
        {final && (
          <section className="panel dark">
            <h2>{final.name}</h2>
            {actions}
          </section>
        )}
      </div>
    </>
  );
}
