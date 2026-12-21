"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { getPools, type SubgraphPool } from "@/lib/subgraph";
import {
  compareDecimals,
  divideDecimals,
  formatDecimal,
  priceFromSqrtPriceX96,
} from "@/lib/price-math";
import { DataState, Panel, PanelHeading } from "@/components/ui";
import { PageIntro } from "@/components/site-shell";
import { useLivePools } from "@/hooks/use-live-pools";

type SortKey = "total_value_locked_usd" | "volume_usd";

export default function PoolsPage() {
  const [pools, setPools] = useState<SubgraphPool[]>([]);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("total_value_locked_usd");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await getPools(100);
      setPools(result);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Subgraph request failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const visible = useMemo(() => {
    const value = query.trim().toLowerCase();
    const matching = pools.filter((pool) =>
      [pool.id, pool.token_0.symbol, pool.token_0.name, pool.token_1.symbol, pool.token_1.name]
        .some((item) => item.toLowerCase().includes(value)),
    );
    return [...matching]
      .sort((a, b) => compareDecimals(b[sortKey], a[sortKey]))
      .slice(0, 20);
  }, [pools, query, sortKey]);

  const live = useLivePools(visible.map((pool) => pool.id), load);

  function displayPrice(pool: SubgraphPool): string {
    const sqrt = live.sqrtPrices[pool.id.toLowerCase()];
    if (live.status !== "live" || !sqrt) return formatDecimal(pool.token_0_price, 8);
    try {
      return formatDecimal(
        priceFromSqrtPriceX96(
          BigInt(sqrt),
          Number(pool.token_0.decimals),
          Number(pool.token_1.decimals),
        ),
        8,
      );
    } catch {
      return formatDecimal(pool.token_0_price, 8);
    }
  }

  return (
    <div>
      <PageIntro eyebrow="Shido DEX V3" title="Liquidity pools" description="Pairs, fee tiers, TVL and volume from the live Shido DEX subgraph." />
      <Panel className="overflow-hidden">
        <PanelHeading
          title="Pools"
          detail={`${pools.length} pools indexed · showing ${visible.length} matching pools`}
          action={
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <label className="relative min-w-[190px] flex-1 sm:flex-none">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Symbol or address" className="h-9 w-full rounded-lg border border-line bg-panel-2 pl-9 pr-3 text-xs text-white outline-none focus:border-accent/50" />
              </label>
              <select value={sortKey} onChange={(event) => setSortKey(event.target.value as SortKey)} className="h-9 rounded-lg border border-line bg-panel-2 px-3 text-xs text-white outline-none">
                <option value="total_value_locked_usd">Sort by TVL</option>
                <option value="volume_usd">Sort by volume</option>
              </select>
            </div>
          }
        />
        <div className="border-b border-line px-5 py-2 text-[10px] text-muted">
          <span className={`mr-1 inline-block h-1.5 w-1.5 rounded-full ${live.status === "live" ? "bg-accent" : "bg-red-400"}`} />
          {live.status === "live" ? "Live swap events · price updates are event-driven" : "Disconnected · polling every 5 seconds"}
        </div>
        <DataState loading={loading && !pools.length} error={!pools.length ? error : null} empty={!visible.length && !loading && !error} emptyMessage={query ? "No pools match this search." : "No pools are currently indexed."} />
        {visible.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Pool</th><th>Token 1 per token 0</th><th>Fee tier</th><th>TVL</th><th>Volume</th><th>Liquidity</th><th>Transactions</th></tr></thead>
              <tbody>
                {visible.map((pool) => <tr key={pool.id}>
                  <td>
                    <Link href={`/pools/${pool.id}`} className="flex items-center gap-3">
                      <span className="flex -space-x-2">
                        <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-panel bg-panel-3 text-[9px] font-bold text-accent">{pool.token_0.symbol.slice(0, 1)}</span>
                        <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-panel bg-panel-2 text-[9px] font-bold text-white">{pool.token_1.symbol.slice(0, 1)}</span>
                      </span>
                      <span className="font-semibold text-white hover:text-accent">{pool.token_0.symbol} / {pool.token_1.symbol}</span>
                    </Link>
                  </td>
                  <td>{displayPrice(pool)}</td>
                  <td>{formatDecimal(divideDecimals(pool.fee_tier, "10000"), 2)}%</td>
                  <td>${formatDecimal(pool.total_value_locked_usd, 2)}</td>
                  <td>${formatDecimal(pool.volume_usd, 2)}</td>
                  <td>{pool.liquidity}</td>
                  <td>{pool.tx_count}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
