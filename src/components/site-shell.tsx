"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import logoMono from "../../design/logo-mono.png";
import AddressPage from "@/components/routes/address-page";
import BlockPage from "@/components/routes/block-page";
import PoolDetailPage from "@/components/routes/pool-page";
import { SubgraphSourceNotice } from "@/components/subgraph-source-notice";
import TokenPage from "@/components/routes/token-page";
import TransactionPage from "@/components/routes/transaction-page";

type StaticDetailRoute =
  | { type: "address"; value: string }
  | { type: "block"; value: string }
  | { type: "pool"; value: string }
  | { type: "token"; value: string }
  | { type: "transaction"; value: string };

function getStaticDetailRoute(pathname: string): StaticDetailRoute | null {
  const match = /^\/(address|block|pools|token|tx)\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;

  let value: string;
  try {
    value = decodeURIComponent(match[2]);
  } catch {
    return null;
  }

  switch (match[1]) {
    case "address":
      return { type: "address", value };
    case "block":
      return { type: "block", value };
    case "pools":
      return { type: "pool", value };
    case "token":
      return { type: "token", value };
    case "tx":
      return { type: "transaction", value };
    default:
      return null;
  }
}

function StaticDetailRoute({ route }: { route: StaticDetailRoute }) {
  switch (route.type) {
    case "address":
      return <AddressPage address={route.value} />;
    case "block":
      return <BlockPage number={route.value} />;
    case "pool":
      return <PoolDetailPage address={route.value} />;
    case "token":
      return <TokenPage address={route.value} />;
    case "transaction":
      return <TransactionPage hash={route.value} />;
  }
}

export function SiteShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const staticPathname = useSyncExternalStore(
    (notify) => {
      window.addEventListener("popstate", notify);
      return () => window.removeEventListener("popstate", notify);
    },
    () => window.location.pathname,
    () => "/",
  );
  const staticDetailRoute = getStaticDetailRoute(staticPathname);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInput.current?.focus();
        searchInput.current?.select();
      }
    }

    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    if (!value) return;
    if (/^0x[0-9a-fA-F]{64}$/.test(value)) {
      navigateToStaticDetail(`/tx/${value}/`);
    } else if (/^\d+$/.test(value)) {
      navigateToStaticDetail(`/block/${value}/`);
    } else {
      router.push(`/search?q=${encodeURIComponent(value)}`);
    }
  }

  function navigateStaticDetail(event: React.MouseEvent<HTMLElement>) {
    if (!(event.target instanceof Element)) return;
    const anchor = event.target.closest("a");
    if (!(anchor instanceof HTMLAnchorElement) || anchor.origin !== window.location.origin) return;
    const isDynamicDetail = /^\/(?:tx|address|block|token|pools)\/[^/]+\/?$/.test(anchor.pathname);
    const isHomeFromDynamicDetail = staticDetailRoute !== null && anchor.pathname === "/";
    if (!isDynamicDetail && !isHomeFromDynamicDetail) return;
    event.preventDefault();
    event.stopPropagation();
    if (isDynamicDetail) {
      navigateToStaticDetail(anchor.href);
    } else {
      router.push("/");
      navigateToStaticDetail("/");
    }
  }

  function navigateToStaticDetail(path: string) {
    window.history.pushState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }

  function renderPage() {
    return staticDetailRoute
      ? <StaticDetailRoute route={staticDetailRoute} />
      : children;
  }

  return (
    <div className="app-shell" onClickCapture={navigateStaticDetail}>
      <header className="site-header">
        <div className="site-header-inner">
          <Link href="/" className="site-brand" aria-label="Shidazone home">
            <Image src={logoMono} alt="" width={48} height={48} priority className="site-brand-logo" />
            <span className="site-brand-copy">
              <span className="site-brand-name">SHIDAZONE</span>
              <span className="site-brand-subtitle">SHIDO NETWORK</span>
            </span>
          </Link>

          <form
            onSubmit={submitSearch}
            className="site-search"
          >
            <Search size={20} aria-hidden="true" className="site-search-icon" />
            <input
              ref={searchInput}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search token, TX, wallet address, block..."
              aria-label="Search the Shido network"
            />
            <kbd className="site-search-shortcut" aria-hidden="true">⌘ K</kbd>
            <button type="submit" className="site-search-submit">Search</button>
          </form>

          <div className="site-header-actions">
            <span className="network-badge">Shido 9008</span>
            <div className="wallet-button site-wallet-button">
              <ConnectButton
                showBalance={false}
                chainStatus="none"
                accountStatus={{ smallScreen: "avatar", largeScreen: "address" }}
              />
            </div>
          </div>
        </div>
      </header>
      <main className="site-main">
        <SubgraphSourceNotice />
        {renderPage()}
      </main>
    </div>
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

export function BackLink() {
  return (
    <Link href="/" className="back-home-link">
      <ArrowLeft size={15} aria-hidden="true" />
      Back to Home
    </Link>
  );
}
