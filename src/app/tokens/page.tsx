"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { getShidoUsdPrice, getTokens, type SubgraphToken } from "@/lib/subgraph";
import { formatDecimal, multiplyDecimals } from "@/lib/price-math";
import { shorten } from "@/lib/utils";
import { DataState, Panel, PanelHeading } from "@/components/ui";
import { PageIntro } from "@/components/site-shell";
import { SubgraphSourceNotice } from "@/components/subgraph-source-notice";
import { TokenLogo } from "@/components/token-logo";

export default function TokensPage() {
  const [tokens, setTokens] = useState<SubgraphToken[]>([]);
  const [shidoUsdPrice, setShidoUsdPrice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getTokens(100), getShidoUsdPrice()])
      .then(([tokenResult, usdPrice]) => {
        if (!active) return;
        setTokens(tokenResult);
        setShidoUsdPrice(usdPrice);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Subgraph request failed");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return tokens;
    return tokens.filter((token) =>
      [token.symbol, token.name, token.id].some((item) =>
        item.toLowerCase().includes(value),
      ),
    );
  }, [query, tokens]);

  return (
    <div>
      <PageIntro eyebrow="Shido DEX" title="Tokens" description="Tokens and derived prices indexed by the live Shido DEX subgraph." />
      <p className="subgraph-source-caption"><SubgraphSourceNotice liveMessage="Live token data from the DEX subgraph" /></p>
      <Panel className="overflow-hidden">
        <PanelHeading
          title="Token list"
          detail={`${tokens.length} tokens returned · prices derive from the subgraph's SHIDO/USD bundle`}
          action={
            <label className="relative block w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search symbol or address" className="h-9 w-full rounded-lg border border-line bg-panel-2 pl-9 pr-3 text-xs text-white outline-none focus:border-accent/50" />
            </label>
          }
        />
        <DataState loading={loading} error={error} empty={!filtered.length && !loading && !error} emptyMessage="No tokens match this search." />
        {filtered.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Token</th><th>Price (USD)</th><th>Price (SHIDO)</th><th>TVL</th><th>Volume</th><th>Transactions</th></tr></thead>
              <tbody>
                {filtered.map((token) => {
                  const usdPrice = shidoUsdPrice
                    ? multiplyDecimals(token.derived_eth, shidoUsdPrice)
                    : null;
                  return <tr key={token.id}>
                    <td>
                      <Link href={`/token/${token.id}`} className="flex items-center gap-3">
                        <TokenLogo address={token.id} symbol={token.symbol} size={32} />
                        <span><span className="block font-semibold text-white">{token.symbol}</span><span className="mt-1 block text-[10px] text-muted">{token.name}</span></span>
                      </Link>
                      <Link href={`/token/${token.id}`} className="sr-only">Token {shorten(token.id)}</Link>
                    </td>
                    <td>{usdPrice ? `$${formatDecimal(usdPrice, 8)}` : "USD unavailable"}</td>
                    <td>{formatDecimal(token.derived_eth, 8)} SHIDO</td>
                    <td>${formatDecimal(token.total_value_locked_usd, 2)}</td>
                    <td>${formatDecimal(token.volume_usd, 2)}</td>
                    <td>{token.tx_count}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
