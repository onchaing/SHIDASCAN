"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowLeft } from "lucide-react";
import {
  getPool,
  getRecentSwaps,
  getShidoUsdPrice,
  type SubgraphPool,
  type SubgraphSwap,
} from "@/lib/subgraph";
import {
  divideDecimals,
  formatDecimal,
  multiplyDecimals,
  priceFromSqrtPriceX96,
} from "@/lib/price-math";
import { shorten } from "@/lib/utils";
import { Badge, DataState, Metric, Panel, PanelHeading } from "@/components/ui";
import { PageIntro } from "@/components/site-shell";
import { useLivePools } from "@/hooks/use-live-pools";

export default function PoolDetailPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const [address, setAddress] = useState("");
  const [pool, setPool] = useState<SubgraphPool | null>(null);
  const [swaps, setSwaps] = useState<SubgraphSwap[]>([]);
  const [shidoUsdPrice, setShidoUsdPrice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [swapsError, setSwapsError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!address) return;
    const [poolResult, swapsResult, usdResult] = await Promise.allSettled([
      getPool(address),
      getRecentSwaps(address),
      getShidoUsdPrice(),
    ]);
    if (poolResult.status === "fulfilled") {
      setPool(poolResult.value);
      setError(null);
    } else {
      setError(poolResult.reason instanceof Error ? poolResult.reason.message : "Pool request failed");
    }
    if (swapsResult.status === "fulfilled") {
      setSwaps(swapsResult.value);
      setSwapsError(null);
    } else {
      setSwapsError(swapsResult.reason instanceof Error ? swapsResult.reason.message : "Swap request failed");
    }
    if (usdResult.status === "fulfilled") setShidoUsdPrice(usdResult.value);
    setLoading(false);
  }, [address]);

  useEffect(() => {
    let active = true;
    void params.then(({ address: value }) => {
      if (!active) return;
      setAddress(value);
    });
    return () => {
      active = false;
    };
  }, [params]);

  useEffect(() => {
    if (!address) return;
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [address, load]);

  const liveState = useLivePools(pool ? [pool.id] : [], load);
  const livePoolPrice = (() => {
    const sqrt = pool ? liveState.sqrtPrices[pool.id.toLowerCase()] : undefined;
    if (!pool || liveState.status !== "live" || !sqrt) return null;
    try {
      return priceFromSqrtPriceX96(
        BigInt(sqrt),
        Number(pool.token_0.decimals),
        Number(pool.token_1.decimals),
      );
    } catch {
      return null;
    }
  })();
  const token0Price = livePoolPrice ?? pool?.token_0_price ?? null;
  const token1Price = livePoolPrice
    ? divideDecimals("1", livePoolPrice)
    : pool?.token_1_price ?? null;

  const token0Usd = pool && shidoUsdPrice
    ? multiplyDecimals(pool.token_0.derived_eth, shidoUsdPrice)
    : null;
  const token1Usd = pool && shidoUsdPrice
    ? multiplyDecimals(pool.token_1.derived_eth, shidoUsdPrice)
    : null;
  const chartData = pool?.pool_day_data.flatMap((day) => {
    try {
      return [{
        date: new Date(day.date * 1000).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }),
        price: priceFromSqrtPriceX96(
          BigInt(day.sqrt_price),
          Number(pool.token_0.decimals),
          Number(pool.token_1.decimals),
        ),
        volume: day.volume_usd,
      }];
    } catch {
      return [];
    }
  }) ?? [];

  return (
    <div>
      <PageIntro
        eyebrow="Shido DEX / Pool"
        title={pool ? `${pool.token_0.symbol} / ${pool.token_1.symbol}` : "Pool details"}
        description={address}
        action={<Link href="/pools" className="inline-flex items-center gap-2 text-xs text-muted hover:text-white"><ArrowLeft size={14} /> All pools</Link>}
      />
      {pool ? (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <Badge tone={liveState.status === "live" ? "green" : "red"}>
            <span className={`h-1.5 w-1.5 rounded-full ${liveState.status === "live" ? "bg-accent" : "bg-red-400"}`} />
            {liveState.status === "live" ? "Live" : "Disconnected"}
          </Badge>
          <Badge>{formatDecimal(divideDecimals(pool.fee_tier, "10000"), 2)}% fee tier</Badge>
          <span className="text-xs text-muted">Updates via swap events and 5-second subgraph polling</span>
        </div>
      ) : null}
      <DataState loading={loading && !pool} error={!pool ? error : null} empty={!pool && !loading && !error} emptyMessage="Pool not found." />
      {pool ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Total value locked" value={`$${formatDecimal(pool.total_value_locked_usd, 2)}`} detail="Reported by subgraph" />
            <Metric label="24h volume" value={`$${formatDecimal(pool.pool_day_data.at(-1)?.volume_usd ?? "0", 2)}`} detail="Latest pool-day record" />
            <Metric label={`${pool.token_0.symbol} price`} value={`${formatDecimal(token0Price, 8)} ${pool.token_1.symbol}`} detail={token0Usd ? `$${formatDecimal(token0Usd, 8)} USD` : "USD unavailable"} />
            <Metric label={`${pool.token_1.symbol} price`} value={`${formatDecimal(token1Price, 8)} ${pool.token_0.symbol}`} detail={token1Usd ? `$${formatDecimal(token1Usd, 8)} USD` : "USD unavailable"} />
          </div>
          <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
            <Panel className="overflow-hidden">
              <PanelHeading title="Pool price history" detail="Latest available daily observations from PoolDayData · price uses sqrt_price with token decimals and is shown as token 1 per token 0" />
              {chartData.length ? (
                <div className="h-[300px] p-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid stroke="#222b33" vertical={false} />
                      <XAxis dataKey="date" tick={{ fill: "#8c98a4", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "#8c98a4", fontSize: 10 }} axisLine={false} tickLine={false} width={66} tickFormatter={(value: number) => formatDecimal(String(value), 5)} />
                      <Tooltip contentStyle={{ background: "#10151b", border: "1px solid #222b33", borderRadius: 12, color: "#f5f7f8" }} formatter={(value) => [String(value), `${pool.token_1.symbol} / ${pool.token_0.symbol}`]} />
                      <Line type="monotone" dataKey="price" stroke="#42e8aa" strokeWidth={2} dot={false} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : <DataState loading={false} error={null} empty emptyMessage="Daily price history is not available for this pool." />}
            </Panel>
            <Panel className="overflow-hidden">
              <PanelHeading title="Pool details" detail="Current subgraph state" />
              <div className="divide-y divide-line px-5">
                <div className="flex justify-between gap-3 py-4 text-xs"><span className="text-muted">Pool address</span><span className="font-mono text-white">{shorten(pool.id, 10, 8)}</span></div>
                <div className="flex justify-between gap-3 py-4 text-xs"><span className="text-muted">Liquidity</span><span className="font-mono text-white">{pool.liquidity}</span></div>
                <div className="flex justify-between gap-3 py-4 text-xs"><span className="text-muted">Transactions</span><span className="text-white">{pool.tx_count}</span></div>
                <div className="flex justify-between gap-3 py-4 text-xs"><span className="text-muted">Sqrt price X96</span><span className="max-w-[65%] break-all text-right font-mono text-white">{pool.sqrt_price}</span></div>
                <div className="flex justify-between gap-3 py-4 text-xs"><span className="text-muted">Token 0</span><Link href={`/token/${pool.token_0.id}`} className="text-accent hover:underline">{pool.token_0.symbol}</Link></div>
                <div className="flex justify-between gap-3 py-4 text-xs"><span className="text-muted">Token 1</span><Link href={`/token/${pool.token_1.id}`} className="text-accent hover:underline">{pool.token_1.symbol}</Link></div>
              </div>
            </Panel>
          </div>
          <Panel className="mt-5 overflow-hidden">
            <PanelHeading title="Recent swaps" detail={`${swaps.length} recent swaps indexed by the subgraph`} />
            <DataState loading={loading && !swaps.length} error={!swaps.length ? swapsError : null} empty={!swaps.length && !loading && !swapsError} emptyMessage="No swaps are currently indexed for this pool." />
            {swaps.length ? (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead><tr><th>Time</th><th>Sender</th><th>Amount 0</th><th>Amount 1</th><th>USD volume</th><th>Transaction</th></tr></thead>
                  <tbody>
                    {swaps.map((swap) => (
                      <tr key={swap.id}>
                        <td>{new Date(Number(swap.timestamp) * 1000).toLocaleString()}</td>
                        <td><Link href={`/address/${swap.sender}`} className="font-mono text-muted hover:text-white">{shorten(swap.sender)}</Link></td>
                        <td>{formatDecimal(swap.amount_0, 6)} {pool.token_0.symbol}</td>
                        <td>{formatDecimal(swap.amount_1, 6)} {pool.token_1.symbol}</td>
                        <td>${formatDecimal(swap.amount_usd, 2)}</td>
                        <td><Link href={`/tx/${swap.transaction.id}`} className="font-mono text-accent hover:underline">{shorten(swap.transaction.id, 8, 6)}</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </Panel>
        </>
      ) : null}
    </div>
  );
}
