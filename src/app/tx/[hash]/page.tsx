"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatEther, formatUnits } from "viem";
import { ArrowLeft, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { getTransaction, type ExplorerTransaction } from "@/lib/explorer-api";
import { explorerLink, shorten } from "@/lib/utils";
import { Badge, DataState, Panel, PanelHeading } from "@/components/ui";
import { DetailRow } from "@/components/detail";
import { PageIntro } from "@/components/site-shell";

export default function TransactionPage({
  params,
}: {
  params: Promise<{ hash: string }>;
}) {
  const [hash, setHash] = useState("");
  const [transaction, setTransaction] = useState<ExplorerTransaction | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void params.then(({ hash: value }) => {
      if (!active) return;
      setHash(value);
      void getTransaction(value)
        .then((result) => {
          if (active) setTransaction(result);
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

  const blockNumber = transaction?.block_number ?? transaction?.block;

  return (
    <div>
      <PageIntro
        eyebrow="Explorer / Transaction"
        title="Transaction details"
        description={hash ? `Transaction ${shorten(hash, 12, 8)}` : "Loading transaction"}
        action={<Link href="/" className="inline-flex items-center gap-2 text-xs text-muted hover:text-white"><ArrowLeft size={14} /> Back to explorer</Link>}
      />
      <Panel className="overflow-hidden">
        <PanelHeading title="Overview" detail="On-chain transaction data from ShidoScan" />
        <DataState loading={loading} error={error} empty={!transaction && !loading && !error} emptyMessage="Transaction not found." />
        {transaction ? (
          <dl>
            <DetailRow label="Transaction hash"><span className="font-mono">{transaction.hash}</span></DetailRow>
            <DetailRow label="Status"><Badge tone={transaction.status?.toLowerCase().includes("fail") ? "red" : "green"}><CheckCircle2 size={12} />{transaction.status ?? "Indexed"}</Badge></DetailRow>
            <DetailRow label="Block">{blockNumber !== null && blockNumber !== undefined ? <Link className="text-accent hover:underline" href={`/block/${blockNumber}`}>{blockNumber}</Link> : "—"}</DetailRow>
            <DetailRow label="Timestamp">{transaction.timestamp ? new Date(transaction.timestamp).toLocaleString() : "—"}</DetailRow>
            <DetailRow label="From"><Link className="font-mono text-accent hover:underline" href={`/address/${transaction.from.hash}`}>{transaction.from.name ?? transaction.from.hash}</Link></DetailRow>
            <DetailRow label="To">{transaction.to ? <Link className="font-mono text-accent hover:underline" href={`/address/${transaction.to.hash}`}>{transaction.to.name ?? transaction.to.hash}</Link> : "Contract creation"}</DetailRow>
            <DetailRow label="Value">{formatEther(BigInt(transaction.value || "0"))} SHIDO</DetailRow>
            <DetailRow label="Transaction fee">{transaction.fee?.value ? `${formatEther(BigInt(transaction.fee.value))} SHIDO` : "—"}</DetailRow>
            <DetailRow label="Gas used">{transaction.gas_used ?? "—"}</DetailRow>
            <DetailRow label="Gas price">{transaction.gas_price ? `${formatUnits(BigInt(transaction.gas_price), 9)} Gwei` : "—"}</DetailRow>
            <DetailRow label="Method">{transaction.method ?? "Contract interaction"}</DetailRow>
            {transaction.raw_input ? <DetailRow label="Input data"><code className="break-all font-mono text-xs text-muted">{transaction.raw_input}</code></DetailRow> : null}
          </dl>
        ) : null}
      </Panel>

      {transaction?.token_transfers?.length ? (
        <Panel className="mt-5 overflow-hidden">
          <PanelHeading title="Token transfers" detail={`${transaction.token_transfers.length} transfer(s) reported`} />
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Token</th><th>From</th><th>To</th><th>Amount</th></tr></thead>
              <tbody>
                {transaction.token_transfers.map((transfer, index) => {
                  const token = transfer.total.token ?? transfer.token;
                  const decimals = Number(transfer.total.decimals ?? token?.decimals ?? "18");
                  const amount = formatUnits(BigInt(transfer.total.value || "0"), decimals);
                  return (
                    <tr key={`${transfer.transaction_hash ?? hash}-${index}`}>
                      <td>{token?.address || token?.address_hash ? <Link href={`/token/${token.address ?? token.address_hash}`} className="text-accent hover:underline">{token.symbol ?? token.name ?? "Token"}</Link> : token?.symbol ?? token?.name ?? "Token"}</td>
                      <td><Link href={`/address/${transfer.from.hash}`} className="font-mono text-muted hover:text-white">{shorten(transfer.from.hash)}</Link></td>
                      <td><Link href={`/address/${transfer.to.hash}`} className="font-mono text-muted hover:text-white">{shorten(transfer.to.hash)}</Link></td>
                      <td>{amount}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
      <a href={explorerLink(`tx/${hash}`)} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-xs text-muted hover:text-accent">Open on ShidoScan <ArrowUpRight size={13} /></a>
    </div>
  );
}
