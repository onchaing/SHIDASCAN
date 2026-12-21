"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatUnits } from "viem";
import { ArrowLeft } from "lucide-react";
import {
  getToken,
  getTokenTransfers,
  type ExplorerToken,
  type TokenTransfer,
} from "@/lib/explorer-api";
import { shorten } from "@/lib/utils";
import { Badge, DataState, Panel, PanelHeading } from "@/components/ui";
import { DetailRow } from "@/components/detail";
import { PageIntro } from "@/components/site-shell";

function safeDecimals(value: string | null | undefined): number {
  const parsed = Number(value ?? "18");
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 255 ? parsed : 18;
}

export default function TokenPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const [address, setAddress] = useState("");
  const [token, setToken] = useState<ExplorerToken | null>(null);
  const [transfers, setTransfers] = useState<TokenTransfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void params.then(({ address: value }) => {
      setAddress(value);
      Promise.all([getToken(value), getTokenTransfers(value)])
        .then(([tokenResult, transferResult]) => {
          if (!active) return;
          setToken(tokenResult);
          setTransfers(transferResult.items);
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

  const decimals = safeDecimals(token?.decimals);

  return (
    <div>
      <PageIntro
        eyebrow="Explorer / Token"
        title={token?.name ?? token?.symbol ?? "Token details"}
        description={address}
        action={<Link href="/tokens" className="inline-flex items-center gap-2 text-xs text-muted hover:text-white"><ArrowLeft size={14} /> Tokens</Link>}
      />
      <Panel className="overflow-hidden">
        <PanelHeading title="Token overview" detail="Token contract data indexed by ShidoScan" />
        <DataState loading={loading} error={error} empty={!token && !loading && !error} emptyMessage="Token not found." />
        {token ? (
          <dl>
            <DetailRow label="Token name">{token.name ?? "—"}</DetailRow>
            <DetailRow label="Symbol"><Badge tone="green">{token.symbol ?? "Unknown"}</Badge></DetailRow>
            <DetailRow label="Contract address"><span className="font-mono">{token.address}</span></DetailRow>
            <DetailRow label="Decimals">{token.decimals ?? "—"}</DetailRow>
            <DetailRow label="Total supply">{token.total_supply ? formatUnits(BigInt(token.total_supply), decimals) : "—"}</DetailRow>
            <DetailRow label="Holders">{token.holders_count ?? "Not provided by source"}</DetailRow>
            <DetailRow label="Token type">{token.type ?? "—"}</DetailRow>
          </dl>
        ) : null}
      </Panel>
      <Panel className="mt-5 overflow-hidden">
        <PanelHeading title="Recent transfers" detail={`${transfers.length} transfers returned by ShidoScan`} />
        <DataState loading={loading && transfers.length === 0} error={error && transfers.length === 0 ? error : null} empty={!transfers.length && !loading && !error} emptyMessage="No transfers found." />
        {transfers.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Transaction</th><th>From</th><th>To</th><th>Amount</th><th>Token</th></tr></thead>
              <tbody>
                {transfers.map((transfer, index) => {
                  const transferToken = transfer.total.token ?? transfer.token ?? token;
                  const unitDecimals = safeDecimals(transfer.total.decimals ?? transferToken?.decimals);
                  return <tr key={`${transfer.transaction_hash ?? address}-${index}`}>
                    <td>{transfer.transaction_hash ? <Link href={`/tx/${transfer.transaction_hash}`} className="font-mono text-accent hover:underline">{shorten(transfer.transaction_hash, 10, 6)}</Link> : "—"}</td>
                    <td><Link href={`/address/${transfer.from.hash}`} className="font-mono text-muted hover:text-white">{shorten(transfer.from.hash)}</Link></td>
                    <td><Link href={`/address/${transfer.to.hash}`} className="font-mono text-muted hover:text-white">{shorten(transfer.to.hash)}</Link></td>
                    <td>{formatUnits(BigInt(transfer.total.value || "0"), unitDecimals)}</td>
                    <td>{transferToken?.symbol ?? "—"}</td>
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
