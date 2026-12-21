"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatEther } from "viem";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import {
  getBlock,
  getBlockTransactions,
  type ExplorerBlock,
  type ExplorerTransaction,
} from "@/lib/explorer-api";
import { explorerLink, shorten } from "@/lib/utils";
import { Badge, DataState, Panel, PanelHeading } from "@/components/ui";
import { DetailRow } from "@/components/detail";
import { PageIntro } from "@/components/site-shell";

export default function BlockPage({
  params,
}: {
  params: Promise<{ number: string }>;
}) {
  const [number, setNumber] = useState("");
  const [block, setBlock] = useState<ExplorerBlock | null>(null);
  const [transactions, setTransactions] = useState<ExplorerTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void params.then(({ number: value }) => {
      setNumber(value);
      Promise.all([getBlock(value), getBlockTransactions(value)])
        .then(([blockResult, txResult]) => {
          if (!active) return;
          setBlock(blockResult);
          setTransactions(txResult.items);
        })
        .catch((cause: unknown) => {
          if (active) setError(cause instanceof Error ? cause.message : "Request failed");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });
    return () => {
      active = false;
    };
  }, [params]);

  return (
    <div>
      <PageIntro
        eyebrow="Explorer / Block"
        title={`Block #${number || "…"}`}
        description="Block information and transactions indexed by ShidoScan."
        action={<Link href="/" className="inline-flex items-center gap-2 text-xs text-muted hover:text-white"><ArrowLeft size={14} /> Explorer</Link>}
      />
      <Panel className="overflow-hidden">
        <PanelHeading title="Block overview" detail="Confirmed network data" />
        <DataState loading={loading} error={error} empty={!block && !loading && !error} emptyMessage="Block not found." />
        {block ? (
          <dl>
            <DetailRow label="Block height">{block.height}</DetailRow>
            <DetailRow label="Block hash"><span className="font-mono">{block.hash}</span></DetailRow>
            <DetailRow label="Timestamp">{new Date(block.timestamp).toLocaleString()}</DetailRow>
            <DetailRow label="Transactions">{block.transactions_count ?? transactions.length}</DetailRow>
            <DetailRow label="Gas used">{block.gas_used ?? "—"}</DetailRow>
            <DetailRow label="Gas limit">{block.gas_limit ?? "—"}</DetailRow>
            <DetailRow label="Miner">{block.miner ? <Link href={`/address/${block.miner.hash}`} className="font-mono text-accent hover:underline">{block.miner.name ?? block.miner.hash}</Link> : "—"}</DetailRow>
          </dl>
        ) : null}
      </Panel>
      <Panel className="mt-5 overflow-hidden">
        <PanelHeading title="Transactions in this block" detail={`${transactions.length} transaction(s) returned by Blockscout`} />
        <DataState loading={loading && transactions.length === 0} error={error && transactions.length === 0 ? error : null} empty={transactions.length === 0 && !loading && !error} emptyMessage="This block has no transactions." />
        {transactions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Transaction hash</th><th>From</th><th>To</th><th>Value (SHIDO)</th><th>Status</th></tr></thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.hash}>
                    <td><Link href={`/tx/${tx.hash}`} className="font-mono text-accent hover:underline">{shorten(tx.hash, 10, 6)}</Link></td>
                    <td><Link href={`/address/${tx.from.hash}`} className="font-mono text-muted hover:text-white">{shorten(tx.from.hash)}</Link></td>
                    <td>{tx.to ? <Link href={`/address/${tx.to.hash}`} className="font-mono text-muted hover:text-white">{shorten(tx.to.hash)}</Link> : "Create"}</td>
                    <td>{formatEther(BigInt(tx.value || "0"))}</td>
                    <td><Badge tone={tx.status?.toLowerCase().includes("fail") ? "red" : "green"}>{tx.status ?? "Indexed"}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>
      <a href={explorerLink(`block/${number}`)} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-xs text-muted hover:text-accent">Open on ShidoScan <ArrowUpRight size={13} /></a>
    </div>
  );
}
