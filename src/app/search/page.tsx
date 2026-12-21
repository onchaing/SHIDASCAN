"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, ArrowUpRight } from "lucide-react";
import { searchExplorer, type ExplorerSearchItem } from "@/lib/explorer-api";
import { DataState, Panel, PanelHeading } from "@/components/ui";
import { PageIntro } from "@/components/site-shell";
import { shorten } from "@/lib/utils";

function resultHref(item: ExplorerSearchItem): string {
  const type = item.type.toLowerCase();
  if (type.includes("transaction") && item.transaction_hash) {
    return `/tx/${item.transaction_hash}`;
  }
  if (type.includes("block") && item.block_number !== undefined) {
    return `/block/${item.block_number}`;
  }
  if (type.includes("token") && item.address_hash) {
    return `/token/${item.address_hash}`;
  }
  if (item.address_hash) return `/address/${item.address_hash}`;
  return item.url ?? "#";
}

export default function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<ExplorerSearchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void searchParams.then(({ q = "" }) => {
      setQuery(q);
      if (!q.trim()) {
        setLoading(false);
        return;
      }
      void searchExplorer(q)
        .then((result) => {
          if (active) setItems(result.items);
        })
        .catch((cause: unknown) => {
          if (active) setError(cause instanceof Error ? cause.message : "Search failed");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });
    return () => {
      active = false;
    };
  }, [searchParams]);

  const exactAddress = /^0x[0-9a-fA-F]{40}$/.test(query);
  const exactHash = /^0x[0-9a-fA-F]{64}$/.test(query);
  const exactBlock = /^\d+$/.test(query);

  return (
    <div>
      <PageIntro
        eyebrow="Network search"
        title="Search results"
        description={query ? `Results for “${query}”` : "Search by transaction hash, address, block number, or token symbol."}
      />
      <Panel className="overflow-hidden">
        <PanelHeading title="Matching records" detail="Results supplied by the Blockscout API" />
        <DataState loading={loading} error={error} empty={!items.length && !loading && !error && !exactAddress && !exactHash && !exactBlock} emptyMessage="No matching records found." />
        {!loading && !error && exactHash ? <p className="p-5 text-sm text-muted">Open transaction <Link className="font-mono text-accent hover:underline" href={`/tx/${query}`}>{shorten(query, 12, 8)}</Link></p> : null}
        {!loading && !error && exactBlock ? <p className="p-5 text-sm text-muted">Open block <Link className="text-accent hover:underline" href={`/block/${query}`}>#{query}</Link></p> : null}
        {!loading && !error && exactAddress && !items.length ? (
          <p className="p-5 text-sm text-muted">Open address <Link className="font-mono text-accent hover:underline" href={`/address/${query}`}>{shorten(query, 12, 8)}</Link>. Token addresses are identified by their source result when available.</p>
        ) : null}
        {items.length > 0 ? (
          <div className="divide-y divide-line">
            {items.map((item, index) => {
              const href = resultHref(item);
              return <Link key={`${item.type}-${item.address_hash ?? item.transaction_hash ?? index}`} href={href} className="flex items-center gap-3 px-5 py-4 hover:bg-panel-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-panel-2 text-accent"><Search size={16} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-white">{item.name ?? item.symbol ?? item.address_hash ?? item.transaction_hash ?? item.type}</span>
                  <span className="mt-1 block text-xs text-muted">{item.type} {item.symbol ? `· ${item.symbol}` : ""}</span>
                </span>
                <ArrowUpRight size={15} className="shrink-0 text-muted" />
              </Link>;
            })}
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
