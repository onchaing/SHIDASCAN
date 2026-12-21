"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Blocks,
  CircleDot,
  Search,
} from "lucide-react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { Badge } from "@/components/ui";

const navItems = [
  { label: "Explorer", href: "/" },
  { label: "Pools", href: "/pools" },
  { label: "Tokens", href: "/tokens" },
  { label: "Swap", href: "/swap" },
];

export function SiteShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [query, setQuery] = useState("");

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    if (!value) return;
    if (/^0x[0-9a-fA-F]{64}$/.test(value)) {
      router.push(`/tx/${value}`);
    } else if (/^\d+$/.test(value)) {
      router.push(`/block/${value}`);
    } else {
      router.push(`/search?q=${encodeURIComponent(value)}`);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-[#080b0f]/90 backdrop-blur-xl">
        <div className="mx-auto flex min-h-[72px] max-w-[1440px] items-center gap-5 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-[#06120d]">
              <Blocks size={19} strokeWidth={2.5} />
            </span>
            <span className="hidden text-[15px] font-bold tracking-tight text-white sm:block">
              SHIDO<span className="text-accent">SCAN</span>
            </span>
          </Link>

          <form
            onSubmit={submitSearch}
            className="relative order-3 w-full md:order-none md:mx-auto md:max-w-[430px]"
          >
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by address, tx hash, block or token"
              className="h-10 w-full rounded-xl border border-line bg-panel px-10 pr-12 text-xs text-white outline-none transition placeholder:text-muted/70 focus:border-accent/50"
              aria-label="Search the Shido network"
            />
            <button
              aria-label="Submit search"
              className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-panel-3 hover:text-white"
            >
              <ArrowUpRight size={14} />
            </button>
          </form>

          <nav className="hidden shrink-0 items-center gap-1 lg:flex">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-lg px-3 py-2 text-xs font-medium text-muted transition hover:bg-panel hover:text-white"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Badge tone="green">
              <CircleDot size={11} />
              <span className="hidden sm:inline">Shido</span> 9008
            </Badge>
            <div className="wallet-button">
              <ConnectButton
                showBalance={false}
                chainStatus="icon"
                accountStatus={{ smallScreen: "avatar", largeScreen: "address" }}
              />
            </div>
          </div>
        </div>
        <nav className="flex items-center gap-1 overflow-x-auto border-t border-line/60 px-4 py-2 lg:hidden">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted hover:bg-panel hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
        {children}
      </main>
      <footer className="border-t border-line px-4 py-6 text-center text-xs text-muted">
        Shido network explorer · Live data from ShidoScan and the Shido DEX subgraph
      </footer>
    </>
  );
}

export function PageIntro({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow ? (
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-accent">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm text-muted">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
