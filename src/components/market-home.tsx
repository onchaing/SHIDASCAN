"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowLeftRight, BarChart3 } from "lucide-react";
import { formatUnits } from "viem";
import { CONTRACTS } from "@/lib/contracts";
import { getTransactions, type ExplorerTransaction } from "@/lib/explorer-api";
import { divideDecimals, formatDecimal, priceFromSqrtPriceX96 } from "@/lib/price-math";
import { getPool, getPools, getShidoUsdPrice, type PoolDayData } from "@/lib/subgraph";
import { shorten } from "@/lib/utils";
import { SubgraphSourceNotice } from "@/components/subgraph-source-notice";
import logoBlue from "../../design/logo-blue.png";

type PriceRange = "1H" | "24H" | "7D" | "30D" | "1Y";

interface ChartPoint {
  timestamp: number;
  label: string;
  price: number;
}

const PRICE_RANGES: PriceRange[] = ["1H", "24H", "7D", "30D", "1Y"];

function rangeMessage(range: PriceRange): string | null {
  if (range === "1H" || range === "24H") {
    return "Hourly SHIDO price observations are not available from the current daily subgraph source.";
  }
  if (range === "1Y") {
    return "The available pool history is limited to the latest 30 daily observations.";
  }
  return null;
}

function toChartPoint(day: PoolDayData, token0IsShido: boolean, decimals0: number, decimals1: number): ChartPoint | null {
  try {
    const token1PerToken0 = priceFromSqrtPriceX96(
      BigInt(day.sqrt_price),
      decimals0,
      decimals1,
    );
    const shidoPrice = token0IsShido
      ? token1PerToken0
      : divideDecimals("1", token1PerToken0);
    if (shidoPrice === null) return null;
    return {
      timestamp: day.date * 1000,
      label: new Date(day.date * 1000).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
      price: Number(shidoPrice),
    };
  } catch {
    return null;
  }
}

export default function MarketHome() {
  const [livePrice, setLivePrice] = useState<string | null>(null);
  const [priceLoading, setPriceLoading] = useState(true);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [history, setHistory] = useState<ChartPoint[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<ExplorerTransaction[]>([]);
  const [transactionsLoading, setTransactionsLoading] = useState(true);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);
  const [range, setRange] = useState<PriceRange>("7D");

  useEffect(() => {
    let active = true;

    async function refreshLivePrice() {
      try {
        const value = await getShidoUsdPrice();
        if (!active) return;
        if (!value) {
          setLivePrice(null);
          setPriceError("The subgraph did not return a current SHIDO/USD price.");
        } else {
          setLivePrice(value);
          setPriceError(null);
        }
      } catch (cause) {
        if (active) {
          setPriceError(cause instanceof Error ? cause.message : "SHIDO/USD price request failed.");
        }
      } finally {
        if (active) setPriceLoading(false);
      }
    }

    async function loadHistory() {
      try {
        const pools = await getPools(100);
        const wrappedAddress = CONTRACTS.wshido?.toLowerCase();
        if (!wrappedAddress) throw new Error("The verified WSHIDO address is unavailable.");

        const poolSummary = pools.find((pool) => {
          const token0IsShido = pool.token_0.id.toLowerCase() === wrappedAddress;
          const token1IsShido = pool.token_1.id.toLowerCase() === wrappedAddress;
          const quoteToken = token0IsShido ? pool.token_1 : token1IsShido ? pool.token_0 : null;
          return quoteToken?.symbol.toUpperCase() === "USDC";
        });
        if (!poolSummary) throw new Error("No WSHIDO/USDC pool is available in the live subgraph data.");

        const pool = await getPool(poolSummary.id);
        if (!pool) throw new Error("The selected WSHIDO/USDC pool was not found.");
        const token0IsShido = pool.token_0.id.toLowerCase() === wrappedAddress;
        const points = pool.pool_day_data
          .map((day) =>
            toChartPoint(
              day,
              token0IsShido,
              Number(pool.token_0.decimals),
              Number(pool.token_1.decimals),
            ),
          )
          .filter((point): point is ChartPoint => point !== null);
        if (active) {
          setHistory(points);
          setHistoryError(null);
        }
      } catch (cause) {
        if (active) {
          setHistoryError(cause instanceof Error ? cause.message : "Price history request failed.");
        }
      } finally {
        if (active) setHistoryLoading(false);
      }
    }

    async function refreshTransactions() {
      try {
        const page = await getTransactions();
        if (!active) return;
        setTransactions(page.items.slice(0, 10));
        setTransactionsError(null);
      } catch (cause) {
        if (active) {
          setTransactionsError(
            cause instanceof Error ? cause.message : "Latest transactions request failed.",
          );
        }
      } finally {
        if (active) setTransactionsLoading(false);
      }
    }

    void refreshLivePrice();
    void loadHistory();
    void refreshTransactions();
    const timer = window.setInterval(() => {
      void refreshLivePrice();
      void refreshTransactions();
    }, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const chartPoints = useMemo(() => {
    if (range !== "7D" && range !== "30D") return [];
    const duration = range === "7D" ? 7 : 30;
    const newestObservation = history.at(-1)?.timestamp;
    if (newestObservation === undefined) return [];
    const cutoff = newestObservation - duration * 24 * 60 * 60 * 1000;
    return history.filter((point) => point.timestamp >= cutoff);
  }, [history, range]);

  const unavailableMessage = rangeMessage(range);

  return (
    <div className="market-home">
      <section className="market-price" aria-label="Live Shido price">
        <p className="market-eyebrow">SHIDO / USD · LIVE PRICE</p>
        <p className="market-caption">Shido Network</p>
        <p className="market-price-value" aria-live="polite">
          {priceLoading && livePrice === null
            ? "—"
            : livePrice
              ? `$${formatDecimal(livePrice, 8)}`
              : "—"}
        </p>
        <p className={priceError ? "market-price-note market-error" : "market-price-note"}>
          {priceError
            ? `Live price unavailable: ${priceError}`
            : <SubgraphSourceNotice liveMessage="Live USD price from the Shido DEX subgraph" />}
        </p>
      </section>

      <div className="market-ranges" role="tablist" aria-label="Price chart range">
        {PRICE_RANGES.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={range === item}
            className={range === item ? "market-range is-active" : "market-range"}
            onClick={() => setRange(item)}
          >
            {item}
          </button>
        ))}
      </div>

      <section className="market-chart" aria-label={`${range} SHIDO price chart`}>
        {historyLoading ? (
          <div className="market-chart-state" role="status">Loading live price history…</div>
        ) : historyError ? (
          <div className="market-chart-state market-error" role="alert">
            Price history unavailable: {historyError}
          </div>
        ) : unavailableMessage ? (
          <div className="market-chart-state">{unavailableMessage}</div>
        ) : chartPoints.length === 0 ? (
          <div className="market-chart-state">
            No daily SHIDO/USDC observations are available for this range.
          </div>
        ) : (
          <>
            <div className="market-chart-legend">
              Daily WSHIDO/USDC pool observations · USDC per SHIDO
            </div>
            <div className="market-chart-plot">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartPoints} margin={{ top: 26, right: 0, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="#ededed" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#929292", fontSize: 12, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={30}
                  />
                  <YAxis hide domain={["dataMin", "dataMax"]} />
                  <Tooltip
                    contentStyle={{
                      background: "#fff",
                      border: "1px solid #e5e5e5",
                      borderRadius: 16,
                      color: "#111",
                      boxShadow: "0 8px 30px rgb(0 0 0 / 8%)",
                    }}
                    labelStyle={{ color: "#777" }}
                    formatter={(value) => [
                      `${formatDecimal(String(value), 8)} USDC`,
                      "Price per SHIDO",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="price"
                    stroke="#111"
                    strokeWidth={3}
                    fill="#f4f4f4"
                    fillOpacity={0.75}
                    dot={chartPoints.length === 1 ? { r: 4, fill: "#111" } : false}
                    activeDot={{ r: 5, fill: "#fff", stroke: "#111", strokeWidth: 3 }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </section>

      <section className="latest-transactions" aria-label="Latest transactions">
        <div className="latest-transactions-heading">
          <h2>Latest transactions</h2>
          <span>Live Blockscout data · latest 10</span>
        </div>
        {transactionsLoading && transactions.length === 0 ? (
          <p className="latest-transactions-state" role="status">Loading transactions…</p>
        ) : transactionsError && transactions.length === 0 ? (
          <p className="latest-transactions-state market-error" role="alert">
            Transactions unavailable: {transactionsError}
          </p>
        ) : transactions.length === 0 ? (
          <p className="latest-transactions-state">No recent transactions are available.</p>
        ) : (
          <ol className="latest-transactions-list">
            {transactions.map((transaction) => {
              let value = "—";
              try {
                value = `${formatDecimal(formatUnits(BigInt(transaction.value), 18), 4)} SHIDO`;
              } catch {
                value = "—";
              }
              return (
                <li key={transaction.hash}>
                  <Link href={`/tx/${transaction.hash}`} className="latest-transaction-row">
                    <span className="latest-transaction-hash">{shorten(transaction.hash, 8, 5)}</span>
                    <span className="latest-transaction-method">{transaction.method || "—"}</span>
                    <span className="latest-transaction-block">
                      {transaction.block_number ?? transaction.block ?? "—"}
                    </span>
                    <span className="latest-transaction-value">{value}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <nav className="orb-navigation" aria-label="Main navigation">
        <Link href="/swap" className="orb-link orb-link-swap">
          <span className="orb-frame" aria-hidden="true">
            <span className="orb-core">
              <ArrowLeftRight size={35} strokeWidth={2.2} />
            </span>
          </span>
          <span className="orb-label">Swap</span>
        </Link>
        <Link href="/" className="orb-link orb-link-home" aria-current="page">
          <span className="orb-frame" aria-hidden="true">
            <span className="orb-core">
              <Image
                src={logoBlue}
                alt=""
                width={94}
                height={94}
                className="orb-logo"
              />
            </span>
          </span>
          <span className="orb-label">Home</span>
          <span className="orb-description">Explorer</span>
        </Link>
        <Link href="/pools" className="orb-link orb-link-analysis">
          <span className="orb-frame" aria-hidden="true">
            <span className="orb-core">
              <BarChart3 size={35} strokeWidth={2.5} />
            </span>
          </span>
          <span className="orb-label">Analysis</span>
        </Link>
      </nav>
    </div>
  );
}
