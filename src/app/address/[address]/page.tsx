"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatEther, formatUnits } from "viem";
import { ArrowLeft } from "lucide-react";
import {
  getAddress,
  getAddressTokenBalances,
  getAddressTransactions,
  type ExplorerAddress,
  type ExplorerTransaction,
  type TokenBalance,
} from "@/lib/explorer-api";
import { shorten } from "@/lib/utils";
import { Badge, DataState, Panel, PanelHeading } from "@/components/ui";
import { DetailRow } from "@/components/detail";
import { PageIntro } from "@/components/site-shell";

export default function AddressPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const [address, setAddress] = useState("");
  const [account, setAccount] = useState<ExplorerAddress | null>(null);
  const [balances, setBalances] = useState<TokenBalance[]>([]);
  const [transactions, setTransactions] = useState<ExplorerTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void params.then(({ address: value }) => {
      setAddress(value);
      Promise.all([
        getAddress(value),
        getAddressTokenBalances(value),
        getAddressTransactions(value),
      ])
        .then(([accountResult, balanceResult, txResult]) => {
          if (!active) return;
          setAccount(accountResult);
          setBalances(balanceResult);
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

  const decimalsFor = (value: string | null | undefined) => {
    const parsed = Number(value ?? "18");
    return Number.isInteger(parsed) && parsed >= 0 && parsed <= 255 ? parsed : 18;
  };

  return (
    <div>
      <PageIntro
        eyebrow="Explorer / Address"
        title={account?.name ?? "Address details"}
        description={address}
        action={<Link href="/" className="inline-flex items-center gap-2 text-xs text-muted hover:text-white"><ArrowLeft size={14} /> Explorer</Link>}
      />
      <Panel className="overflow-hidden">
        <PanelHeading title="Account overview" detail="Native balance and contract status" />
        <DataState loading={loading} error={error} empty={!account && !loading && !error} emptyMessage="Address not found." />
        {account ? (
          <dl>
            <DetailRow label="Address"><span className="font-mono">{account.hash}</span></DetailRow>
            <DetailRow label="Type"><Badge tone={account.is_contract ? "green" : "neutral"}>{account.is_contract ? "Contract" : "Externally owned account"}</Badge></DetailRow>
            <DetailRow label="Native balance">{account.coin_balance ? `${formatEther(BigInt(account.coin_balance))} SHIDO` : "—"}</DetailRow>
            <DetailRow label="Contract verification">{account.is_contract ? (account.is_verified ? "Verified" : "Not verified") : "Not applicable"}</DetailRow>
          </dl>
        ) : null}
      </Panel>

      <Panel className="mt-5 overflow-hidden">
        <PanelHeading title="Token holdings" detail="Balances reported by ShidoScan" />
        <DataState loading={loading && balances.length === 0} error={error && balances.length === 0 ? error : null} empty={!balances.length && !loading && !error} emptyMessage="No token balances found." />
        {balances.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Token</th><th>Address</th><th>Balance</th></tr></thead>
              <tbody>
                {balances.map((item, index) => {
                  const token = item.token;
                  const tokenAddress = token.address ?? token.address_hash;
                  return <tr key={tokenAddress ?? `${token.symbol ?? token.name ?? "token"}-${index}`}>
                    <td>{tokenAddress ? <Link href={`/token/${tokenAddress}`} className="text-white hover:text-accent">{token.symbol ?? token.name ?? "Token"}</Link> : token.symbol ?? token.name ?? "Token"}</td>
                    <td>{tokenAddress ? <Link href={`/token/${tokenAddress}`} className="font-mono text-muted hover:text-accent">{shorten(tokenAddress)}</Link> : "—"}</td>
                    <td>{formatUnits(BigInt(item.value), decimalsFor(token.decimals))}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>

      <Panel className="mt-5 overflow-hidden">
        <PanelHeading title="Transactions" detail={`${transactions.length} recent transactions`} />
        <DataState loading={loading && transactions.length === 0} error={error && transactions.length === 0 ? error : null} empty={!transactions.length && !loading && !error} emptyMessage="No transactions found." />
        {transactions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Hash</th><th>Block</th><th>From</th><th>To</th><th>Value (SHIDO)</th></tr></thead>
              <tbody>
                {transactions.map((tx) => <tr key={tx.hash}>
                  <td><Link href={`/tx/${tx.hash}`} className="font-mono text-accent hover:underline">{shorten(tx.hash, 10, 6)}</Link></td>
                  <td>{(tx.block_number ?? tx.block) !== null && (tx.block_number ?? tx.block) !== undefined ? <Link href={`/block/${tx.block_number ?? tx.block}`} className="text-accent hover:underline">{tx.block_number ?? tx.block}</Link> : "—"}</td>
                  <td><Link href={`/address/${tx.from.hash}`} className="font-mono text-muted hover:text-white">{shorten(tx.from.hash)}</Link></td>
                  <td>{tx.to ? <Link href={`/address/${tx.to.hash}`} className="font-mono text-muted hover:text-white">{shorten(tx.to.hash)}</Link> : "Create"}</td>
                  <td>{formatEther(BigInt(tx.value || "0"))}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
