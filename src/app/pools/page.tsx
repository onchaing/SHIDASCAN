"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Flame, Search } from "lucide-react";
import { formatUnits } from "viem";
import { getShidoUsdPrice } from "@/lib/subgraph";
import { getAllMarketTokens, getPools, type MarketToken, type SubgraphPool } from "@/lib/subgraph";
import {
  compareDecimals,
  divideDecimals,
  formatDecimal,
  multiplyDecimals,
  percentageChange,
  priceFromSqrtPriceX96,
} from "@/lib/price-math";
import { DataState, Panel, PanelHeading } from "@/components/ui";
import { BackLink, PageIntro } from "@/components/site-shell";
import { SubgraphSourceNotice } from "@/components/subgraph-source-notice";
import { TokenLogo } from "@/components/token-logo";
import { useLivePools } from "@/hooks/use-live-pools";

type SortKey = "total_value_locked_usd" | "volume_usd";
type AnalysisView = "pool" | "market";

interface MarketRow {
  token: MarketToken;
  priceUsd: string | null;
  marketCap: string | null;
  change24h: string | null;
}

function marketRowsFor(
  tokens: MarketToken[],
  shidoUsdPrice: string | null,
  nowSeconds: number | null,
): MarketRow[] {
  return tokens.map((token) => {
    let priceUsd: string | null = null;
    let marketCap: string | null = null;
    try {
      if (shidoUsdPrice) priceUsd = multiplyDecimals(token.derived_eth, shidoUsdPrice);
      const decimals = Number(token.decimals);
      if (priceUsd && Number.isInteger(decimals) && decimals >= 0 && decimals <= 255) {
        const supply = formatUnits(BigInt(token.total_supply), decimals);
        marketCap = multiplyDecimals(supply, priceUsd);
      }
    } catch {
      priceUsd = null;
      marketCap = null;
    }

    const observations = [...token.token_day_data].sort((a, b) => b.date - a.date);
    const latest = observations[0];
    const previous = observations[1];
    const isRecent =
      latest &&
      nowSeconds !== null &&
      nowSeconds - latest.date >= 0 &&
      nowSeconds - latest.date <= 36 * 60 * 60;
    const isOneDayApart = latest && previous && latest.date - previous.date === 24 * 60 * 60;
    const change24h =
      isRecent && isOneDayApart
        ? percentageChange(latest.price_usd, previous.price_usd)
        : null;
    return { token, priceUsd, marketCap, change24h };
  });
}

function Sparkline({ token, change }: { token: MarketToken; change: string | null }) {
  const points = [...token.token_day_data]
    .sort((a, b) => a.date - b.date)
    .map((item) => Number(item.price_usd))
    .filter((value) => Number.isFinite(value));
  if (points.length < 2) {
    return <span className="market-sparkline-unavailable">—</span>;
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || Math.abs(max) || 1;
  const coordinates = points
    .map((value, index) => {
      const x = (index / (points.length - 1)) * 80;
      const y = 25 - ((value - min) / range) * 22;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const stroke = change === null || compareDecimals(change, "0") >= 0 ? "#22845c" : "#b42318";
  return (
    <svg className="market-sparkline" viewBox="0 0 80 28" role="img" aria-label="Recent daily token price history">
      <polyline points={coordinates} fill="none" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function MarketTicker({ rows, loading, error }: { rows: MarketRow[]; loading: boolean; error: string | null }) {
  const topGainers = useMemo(
    () =>
      [...rows]
        .filter((row) => row.change24h !== null && compareDecimals(row.change24h, "0") > 0)
        .sort((a, b) => compareDecimals(b.change24h ?? "0", a.change24h ?? "0"))
        .slice(0, 3)
        .map((row) => row.token.id.toLowerCase()),
    [rows],
  );
  const gainers = new Set(topGainers);
  const tickerItems = rows.slice(0, 40);

  return (
    <div className="market-ticker" aria-label="Token 24-hour market changes">
      {loading ? (
        <p>Loading live market changes…</p>
      ) : error ? (
        <p className="market-error">Market changes unavailable</p>
      ) : tickerItems.length === 0 ? (
        <p>No token market data is available.</p>
      ) : (
        <div className="market-ticker-window">
          {[0, 1].map((copy) => (
            <div className="market-ticker-track" key={copy} aria-hidden={copy === 1}>
              {tickerItems.map((row) => (
                <Link
                  className="market-ticker-item"
                  href={`/token/${row.token.id}`}
                  key={`${copy}-${row.token.id}`}
                  tabIndex={copy === 1 ? -1 : undefined}
                >
                  {gainers.has(row.token.id.toLowerCase()) ? <Flame size={13} aria-label="Top 24-hour gainer" /> : null}
                  <strong>{row.token.symbol || "—"}</strong>
                  <span className={row.change24h === null ? "" : compareDecimals(row.change24h, "0") >= 0 ? "market-positive" : "market-negative"}>
                    {row.change24h === null ? "—" : `${formatDecimal(row.change24h, 2)}%`}
                  </span>
                </Link>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PoolList({
  pools,
  query,
  setQuery,
  sortKey,
  setSortKey,
  loading,
  error,
  refresh,
}: {
  pools: SubgraphPool[];
  query: string;
  setQuery: (value: string) => void;
  sortKey: SortKey;
  setSortKey: (value: SortKey) => void;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}) {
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

  const live = useLivePools(visible.map((pool) => pool.id), refresh);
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
                      <TokenLogo address={pool.token_0.id} symbol={pool.token_0.symbol} size={28} className="border-2 border-white" />
                      <TokenLogo address={pool.token_1.id} symbol={pool.token_1.symbol} size={28} className="border-2 border-white" />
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
  );
}

function MarketList({
  rows,
  query,
  setQuery,
  loading,
  error,
}: {
  rows: MarketRow[];
  query: string;
  setQuery: (value: string) => void;
  loading: boolean;
  error: string | null;
}) {
  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase();
    const matching = rows.filter((row) =>
      [row.token.id, row.token.symbol, row.token.name].some((item) => item.toLowerCase().includes(value)),
    );
    return matching.sort((a, b) => {
      if (a.marketCap === null) return b.marketCap === null ? 0 : 1;
      if (b.marketCap === null) return -1;
      return -compareDecimals(a.marketCap, b.marketCap);
    });
  }, [rows, query]);
  const gainers = useMemo(
    () =>
      new Set(
        [...rows]
          .filter((row) => row.change24h !== null && compareDecimals(row.change24h, "0") > 0)
          .sort((a, b) => compareDecimals(b.change24h ?? "0", a.change24h ?? "0"))
          .slice(0, 3)
          .map((row) => row.token.id.toLowerCase()),
      ),
    [rows],
  );

  return (
    <section className="market-list-panel">
      <div className="market-list-header">
        <div>
          <h2>Token market</h2>
          <p>Sorted by market capitalization · supply × derived USD price</p>
        </div>
        <div className="market-list-controls">
          <label className="relative block w-full sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search symbol or address" className="h-9 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-xs text-foreground outline-none focus:border-blue-300" />
          </label>
        </div>
      </div>
      {loading ? <p className="market-list-state" role="status">Loading live token data…</p> : error ? <p className="market-list-state market-error" role="alert">Market data unavailable: {error}</p> : filtered.length === 0 ? <p className="market-list-state">No tokens match this search.</p> : (
        <div className="market-cards">
          {filtered.map((row) => {
            const isGainer = gainers.has(row.token.id.toLowerCase());
            const changeTone = row.change24h === null ? "" : compareDecimals(row.change24h, "0") >= 0 ? "market-positive" : "market-negative";
            return (
              <article className="market-card" key={row.token.id}>
                <div className="market-card-top">
                  <TokenLogo address={row.token.id} symbol={row.token.symbol} size={40} />
                  <div className="market-card-title">
                    <Link href={`/token/${row.token.id}`} className="market-card-symbol">
                      {isGainer ? <Flame size={16} aria-label="Top 24-hour gainer" /> : null}
                      {row.token.symbol || "—"}
                    </Link>
                    <span>{row.token.name || "—"}</span>
                  </div>
                  <Sparkline token={row.token} change={row.change24h} />
                </div>
                <div className="market-card-price">
                  {row.priceUsd === null ? "—" : `$${formatDecimal(row.priceUsd, 8)}`}
                </div>
                <div className="market-card-metrics">
                  <div><span>24h change</span><strong className={changeTone}>{row.change24h === null ? "—" : `${formatDecimal(row.change24h, 2)}%`}</strong></div>
                  <div><span>Market cap</span><strong>{row.marketCap === null ? "—" : `$${formatDecimal(row.marketCap, 2)}`}</strong></div>
                </div>
                <div className="market-card-footer">
                  <span>7-day subgraph history</span>
                  <Link href={`/swap?tokenIn=native&tokenOut=${encodeURIComponent(row.token.id)}`} className="market-buy-link">Buy</Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function PoolsPage() {
  const [pools, setPools] = useState<SubgraphPool[]>([]);
  const [tokens, setTokens] = useState<MarketToken[]>([]);
  const [shidoUsdPrice, setShidoUsdPrice] = useState<string | null>(null);
  const [marketTimestamp, setMarketTimestamp] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("total_value_locked_usd");
  const [view, setView] = useState<AnalysisView>("pool");
  const [poolsLoading, setPoolsLoading] = useState(true);
  const [marketLoading, setMarketLoading] = useState(true);
  const [poolsError, setPoolsError] = useState<string | null>(null);
  const [marketError, setMarketError] = useState<string | null>(null);

  const loadPools = useCallback(async () => {
    try {
      const result = await getPools(100);
      setPools(result);
      setPoolsError(null);
    } catch (cause) {
      setPoolsError(cause instanceof Error ? cause.message : "Subgraph request failed");
    } finally {
      setPoolsLoading(false);
    }
  }, []);

  const loadMarket = useCallback(async () => {
    try {
      const [tokenResult, usdPrice] = await Promise.all([getAllMarketTokens(), getShidoUsdPrice()]);
      setTokens(tokenResult);
      setShidoUsdPrice(usdPrice);
      setMarketTimestamp(Math.floor(Date.now() / 1000));
      setMarketError(null);
    } catch (cause) {
      setMarketError(cause instanceof Error ? cause.message : "Market data request failed");
    } finally {
      setMarketLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPools();
      void loadMarket();
    }, 0);
    const refresh = window.setInterval(() => {
      void loadPools();
      void loadMarket();
    }, 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(refresh);
    };
  }, [loadMarket, loadPools]);

  const marketRows = useMemo(() => {
    const rows = marketRowsFor(tokens, shidoUsdPrice, marketTimestamp);
    return rows.sort((a, b) => {
      if (a.marketCap === null) return b.marketCap === null ? 0 : 1;
      if (b.marketCap === null) return -1;
      return compareDecimals(b.marketCap, a.marketCap);
    });
  }, [tokens, shidoUsdPrice, marketTimestamp]);

  return (
    <div className="analysis-page">
      <MarketTicker rows={marketRows} loading={marketLoading} error={marketError} />
      <BackLink />
      <PageIntro eyebrow="Shido DEX V3" title="Analysis" description="Explore live liquidity pools and market capitalization from Shido DEX data." />
      <p className="subgraph-source-caption"><SubgraphSourceNotice liveMessage="Live DEX subgraph data" /></p>
      <div className="analysis-view-selector" role="tablist" aria-label="Analysis view">
        <button type="button" role="tab" aria-selected={view === "pool"} className={view === "pool" ? "is-active" : ""} onClick={() => setView("pool")}>POOL</button>
        <button type="button" role="tab" aria-selected={view === "market"} className={view === "market" ? "is-active" : ""} onClick={() => setView("market")}>MARKET</button>
      </div>
      {view === "pool" ? (
        <PoolList pools={pools} query={query} setQuery={setQuery} sortKey={sortKey} setSortKey={setSortKey} loading={poolsLoading} error={poolsError} refresh={loadPools} />
      ) : (
        <MarketList rows={marketRows} query={query} setQuery={setQuery} loading={marketLoading} error={marketError} />
      )}
    </div>
  );
}
