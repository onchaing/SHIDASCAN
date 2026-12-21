"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Fuel,
  Landmark,
  RefreshCw,
} from "lucide-react";
import { formatUnits } from "viem";
import { publicClient } from "@/lib/public-client";
import {
  getBlocks,
  getTransactions,
  type ExplorerBlock,
  type ExplorerTransaction,
} from "@/lib/explorer-api";
import { getPools, type SubgraphPool } from "@/lib/subgraph";
import { formatDecimal } from "@/lib/price-math";
import { shorten } from "@/lib/utils";
import { Badge, Button, DataState, Metric, Panel, PanelHeading } from "@/components/ui";
import { PageIntro } from "@/components/site-shell";

function useDashboardData() {
  const [blocks, setBlocks] = useState<ExplorerBlock[]>([]);
  const [transactions, setTransactions] = useState<ExplorerTransaction[]>([]);
  const [pools, setPools] = useState<SubgraphPool[]>([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const [blockNumber, setBlockNumber] = useState<string | null>(null);
  const [gasPrice, setGasPrice] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const failures: string[] = [];
    const [blockResult, txResult, poolResult, chainResult] = await Promise.allSettled([
      getBlocks(),
      getTransactions(),
      getPools(5),
      Promise.all([publicClient.getBlockNumber(), publicClient.getGasPrice()]),
    ]);
    if (blockResult.status === "fulfilled") setBlocks(blockResult.value.items);
    else failures.push(`Blocks: ${blockResult.reason.message ?? "request failed"}`);
    if (txResult.status === "fulfilled") setTransactions(txResult.value.items);
    else failures.push(`Transactions: ${txResult.reason.message ?? "request failed"}`);
    if (poolResult.status === "fulfilled") setPools(poolResult.value);
    else failures.push(`Pools: ${poolResult.reason.message ?? "request failed"}`);
    if (chainResult.status === "fulfilled") {
      setBlockNumber(chainResult.value[0].toString());
      setGasPrice(formatUnits(chainResult.value[1], 9));
    } else {
      failures.push(`RPC: ${chainResult.reason.message ?? "request failed"}`);
    }
    setErrors(failures);
    setLoading(false);
  }

  useEffect(() => {
    const initialTimer = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 15_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, []);

  return { blocks, transactions, pools, loading, errors, blockNumber, gasPrice, reload: load };
}

export default function Home() {
  const data = useDashboardData();

  return (
    <div>
      <PageIntro
        eyebrow="Shido Network · Chain 9008"
        title="Explore the Shido ecosystem"
        description="Live network activity, verified on-chain data and liquidity across Shido."
        action={
          <Button onClick={() => void data.reload()} className="gap-2">
            <RefreshCw size={14} />
            Refresh
          </Button>
        }
      />

      {data.errors.length > 0 ? (
        <div className="mb-5 rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs text-amber-200">
          Some live sources are unavailable: {data.errors.join(" · ")}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Latest block" value={data.blockNumber ?? "—"} detail="Shido mainnet · RPC" />
        <Metric
          label="Gas price"
          value={data.gasPrice ? `${formatDecimal(data.gasPrice, 3)} Gwei` : "—"}
          detail="Current network estimate"
        />
        <Metric
          label="Latest indexed block"
          value={data.blocks[0] ? `#${data.blocks[0].height}` : "—"}
          detail={data.blocks[0] ? new Date(data.blocks[0].timestamp).toLocaleTimeString() : "Blockscout"}
        />
        <Metric label="Top pools" value={data.pools.length ? `${data.pools.length} live` : "—"} detail="Sorted by reported TVL" />
      </div>

      <div className="mt-7 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Panel className="overflow-hidden">
          <PanelHeading
            title="Latest blocks"
            detail="Recent blocks indexed by ShidoScan"
            action={
              <Badge tone="green">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                Live
              </Badge>
            }
          />
          <DataState
            loading={data.loading && data.blocks.length === 0}
            error={data.blocks.length === 0 ? data.errors.find((error) => error.startsWith("Blocks:"))?.replace("Blocks: ", "") ?? null : null}
            empty={data.blocks.length === 0 && !data.loading && !data.errors.some((error) => error.startsWith("Blocks:"))}
          />
          {data.blocks.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr><th>Block</th><th>Age</th><th>Txns</th><th>Producer</th></tr>
                </thead>
                <tbody>
                  {data.blocks.slice(0, 6).map((block) => (
                    <tr key={block.hash}>
                      <td><Link className="font-mono text-accent hover:underline" href={`/block/${block.height}`}>#{block.height}</Link></td>
                      <td>{new Date(block.timestamp).toLocaleTimeString()}</td>
                      <td>{block.transactions_count ?? "—"}</td>
                      <td><Link className="font-mono text-muted hover:text-white" href={`/address/${block.miner?.hash ?? ""}`}>{block.miner?.name ?? shorten(block.miner?.hash ?? "Unknown")}</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <div className="border-t border-line px-5 py-3">
            <Link href="/search?q=latest+blocks" className="inline-flex items-center gap-1 text-xs text-accent hover:underline">View network activity <ChevronRight size={13} /></Link>
          </div>
        </Panel>

        <Panel className="overflow-hidden">
          <PanelHeading
            title="Latest transactions"
            detail="Most recent confirmed activity"
            action={<Button variant="ghost" size="small" onClick={() => void data.reload()}>Refresh</Button>}
          />
          <DataState
            loading={data.loading && data.transactions.length === 0}
            error={data.transactions.length === 0 ? data.errors.find((error) => error.startsWith("Transactions:"))?.replace("Transactions: ", "") ?? null : null}
            empty={data.transactions.length === 0 && !data.loading && !data.errors.some((error) => error.startsWith("Transactions:"))}
          />
          {data.transactions.length > 0 ? (
            <div className="divide-y divide-line">
              {data.transactions.slice(0, 6).map((tx) => (
                <div key={tx.hash} className="flex items-center gap-3 px-5 py-3.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-panel-2 text-accent">
                    {tx.to ? <ArrowUpRight size={15} /> : <ArrowDownLeft size={15} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/tx/${tx.hash}`} className="block truncate font-mono text-xs text-accent hover:underline">{shorten(tx.hash, 10, 6)}</Link>
                    <p className="mt-1 truncate text-[10px] text-muted">From {shorten(tx.from.hash)} → {tx.to ? shorten(tx.to.hash) : "Contract creation"}</p>
                  </div>
                  <span className="shrink-0 text-[10px] text-muted">#{tx.block_number ?? tx.block ?? "—"}</span>
                </div>
              ))}
            </div>
          ) : null}
        </Panel>
      </div>

      <Panel className="mt-5 overflow-hidden">
        <PanelHeading
          title="Top liquidity pools"
          detail="Live Shido DEX V3 subgraph data · ordered by reported TVL"
          action={<Link href="/pools" className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">All pools <ArrowRight size={13} /></Link>}
        />
        <DataState
          loading={data.loading && data.pools.length === 0}
          error={data.pools.length === 0 ? data.errors.find((error) => error.startsWith("Pools:"))?.replace("Pools: ", "") ?? null : null}
          empty={data.pools.length === 0 && !data.loading && !data.errors.some((error) => error.startsWith("Pools:"))}
        />
        {data.pools.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Pair</th><th>Fee</th><th>TVL</th><th>Volume</th><th>Transactions</th></tr></thead>
              <tbody>
                {data.pools.slice(0, 5).map((pool) => (
                  <tr key={pool.id}>
                    <td><Link href={`/pools/${pool.id}`} className="font-semibold text-white hover:text-accent">{pool.token_0.symbol} / {pool.token_1.symbol}</Link></td>
                    <td>{formatDecimal((Number(pool.fee_tier) / 10_000).toString(), 2)}%</td>
                    <td>${formatDecimal(pool.total_value_locked_usd, 2)}</td>
                    <td>${formatDecimal(pool.volume_usd, 2)}</td>
                    <td>{pool.tx_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Link href="/pools" className="group flex items-center justify-between rounded-2xl border border-line bg-panel p-5 transition hover:border-accent/30">
          <div className="flex items-center gap-4">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent"><Landmark size={18} /></span>
            <div><p className="font-semibold text-white">Explore pools</p><p className="mt-1 text-xs text-muted">View liquidity and recent swaps</p></div>
          </div>
          <ChevronRight className="text-muted transition group-hover:translate-x-1 group-hover:text-accent" size={17} />
        </Link>
        <Link href="/swap" className="group flex items-center justify-between rounded-2xl border border-line bg-panel p-5 transition hover:border-accent/30">
          <div className="flex items-center gap-4">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/10 text-accent"><Fuel size={18} /></span>
            <div><p className="font-semibold text-white">Open Shido Swap</p><p className="mt-1 text-xs text-muted">Wallet-connected, non-custodial trading</p></div>
          </div>
          <ChevronRight className="text-muted transition group-hover:translate-x-1 group-hover:text-accent" size={17} />
        </Link>
      </div>
    </div>
  );
}
