"use client";
import { useState, useRef } from "react";
import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import { Menu, X, Search, MessageCircle, Zap } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import type { Block } from "@/lib/db";
export function Reveal({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={false}
      whileInView={reduced ? {} : { y: [10, 0], opacity: [0.8, 1] }}
      viewport={{ once: true }}
    >
      {children}
    </motion.div>
  );
}
export function Logo() {
  return (
    <Link href="/" className="logo">
      <Zap fill="white" />
      <span>
        The <b lang="si">චාජරේ</b>
        <small>by RamMuthu</small>
      </span>
    </Link>
  );
}
export function Header({ nav, wa }: { nav: Block[]; wa: string }) {
  const path = usePathname(),
    dialog = useRef<HTMLDialogElement>(null);
  const [search, set] = useState(false);
  const links = nav.map((n) => (
    <Link
      key={n.slug}
      aria-current={path === n.link ? "page" : undefined}
      onClick={() => dialog.current?.close()}
      href={n.link || "/"}
    >
      {n.name}
    </Link>
  ));
  function open(mode: boolean) {
    set(mode);
    dialog.current?.showModal();
  }
  return (
    <header>
      <div className="wrap bar">
        <Logo />
        <nav>{links}</nav>
        <div className="row">
          <button
            className="plain"
            aria-label="Search"
            onClick={() => open(true)}
          >
            <Search />
          </button>
          <a className="btn desktop" href={wa}>
            <MessageCircle />
            WhatsApp
          </a>
          <button
            className="plain mobile"
            aria-label="Menu"
            onClick={() => open(false)}
          >
            <Menu />
          </button>
        </div>
      </div>
      <dialog
        className={search ? "" : "drawer"}
        ref={dialog}
        aria-label={search ? "Product search" : "Navigation"}
      >
        <motion.div
          key={String(search)}
          initial={{ x: search ? 0 : 40, y: search ? -10 : 0 }}
          animate={{ x: 0, y: 0 }}
        >
          <button
            className="plain float-right"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
          <h2>{search ? "Find a device" : "Menu"}</h2>
          {!search && (
            <div className="stack">
              {links}
              <a href={wa}>WhatsApp</a>
            </div>
          )}
          <form action="/search" className="row">
            <input
              required
              name="q"
              aria-label="Search products"
              placeholder="Search products"
            />
            <button aria-label="Submit search">
              <Search />
            </button>
          </form>
        </motion.div>
      </dialog>
    </header>
  );
}
export function Gallery({ photos, name }: { photos: string[]; name: string }) {
  const [i, set] = useState(0);
  return photos.length ? (
    <div>
      <AnimatePresence mode="wait">
        <motion.div key={i} initial={{ opacity: 0.5 }} animate={{ opacity: 1 }}>
          <Image
            className="photo"
            src={photos[i]}
            width={700}
            height={700}
            alt={name}
          />
        </motion.div>
      </AnimatePresence>
      <div className="row">
        {photos.map((p, j) => (
          <button className="plain" key={p + j} onClick={() => set(j)}>
            <Image
              src={p}
              width={70}
              height={70}
              alt={"View image " + (j + 1)}
            />
          </button>
        ))}
      </div>
    </div>
  ) : null;
}
