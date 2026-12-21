"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  CheckCircle2,
  CircleAlert,
  LoaderCircle,
  Search,
  Settings2,
} from "lucide-react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  formatUnits,
  isAddress,
  parseUnits,
} from "viem";
import { useAccount, useChainId, useSwitchChain } from "wagmi";
import { getPools, type SubgraphPool, type SubgraphToken } from "@/lib/subgraph";
import { CONTRACTS, CONTRACTS_VERIFIED, SWAP_DISABLED_MESSAGE } from "@/lib/contracts";
import { SHIDO_CHAIN_ID } from "@/lib/chain";
import {
  compareDecimals,
  divideDecimals,
  formatDecimal,
} from "@/lib/price-math";
import { readTokenMetadata } from "@/lib/token-metadata";
import type { SwapToken } from "@/hooks/use-quote";
import { useQuote } from "@/hooks/use-quote";
import { useSwap, type SwapStatus } from "@/hooks/use-swap";
import { useTokenBalance } from "@/hooks/use-token-balance";
import { DataState, Panel, PanelHeading, Button, Badge } from "@/components/ui";
import { PageIntro } from "@/components/site-shell";

function tokenKey(token: SwapToken): string {
  return token.isNative ? "native" : token.id.toLowerCase();
}

function toSwapToken(token: SubgraphToken): SwapToken | null {
  const decimals = Number(token.decimals);
  if (!isAddress(token.id) || !Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
    return null;
  }
  return {
    id: token.id,
    symbol: token.symbol,
    name: token.name,
    decimals,
    isNative: false,
  };
}

function statusLabel(status: SwapStatus): string {
  switch (status) {
    case "checking": return "Checking allowance…";
    case "approving": return "Approve token in wallet…";
    case "waiting-approval": return "Waiting for approval…";
    case "confirming": return "Confirm swap in wallet…";
    case "waiting-swap": return "Swap pending…";
    case "success": return "Swap complete";
    case "error": return "Swap failed";
    default: return "Swap";
  }
}

export default function SwapPage() {
  const [pools, setPools] = useState<SubgraphPool[]>([]);
  const [subgraphTokens, setSubgraphTokens] = useState<SubgraphToken[]>([]);
  const [customTokens, setCustomTokens] = useState<SwapToken[]>([]);
  const [tokenInKey, setTokenInKey] = useState("native");
  const [tokenOutKey, setTokenOutKey] = useState("");
  const [amount, setAmount] = useState("");
  const [slippage, setSlippage] = useState("0.5");
  const [tokenSearch, setTokenSearch] = useState("");
  const [metadataError, setMetadataError] = useState<string | null>(null);
  const [metadataLoading, setMetadataLoading] = useState(false);
  const [subgraphLoading, setSubgraphLoading] = useState(true);
  const [subgraphError, setSubgraphError] = useState<string | null>(null);
  const attemptedAddress = useRef("");
  const { address: walletAddress } = useAccount();
  const chainId = useChainId();
  const { switchChain, isPending: switching } = useSwitchChain();
  const { execute, status, error: swapError, transactionHash, approvalHash, reset } = useSwap();

  const nativeToken = useMemo<SwapToken | null>(() => {
    if (!CONTRACTS.wshido) return null;
    return {
      id: CONTRACTS.wshido,
      symbol: "SHIDO",
      name: "Shido",
      decimals: 18,
      isNative: true,
    };
  }, []);

  useEffect(() => {
    let active = true;
    getPools(100)
      .then((poolResult) => {
        if (!active) return;
        const tokenResult = poolResult.flatMap((pool) => [pool.token_0, pool.token_1]);
        const unique = new Map<string, SubgraphToken>();
        tokenResult.forEach((token) => unique.set(token.id.toLowerCase(), token));
        setPools(poolResult);
        setSubgraphTokens([...unique.values()]);
        const topPool = poolResult.find((pool) =>
          pool.token_0.id.toLowerCase() === CONTRACTS.wshido?.toLowerCase() ||
          pool.token_1.id.toLowerCase() === CONTRACTS.wshido?.toLowerCase(),
        );
        const target = topPool
          ? [topPool.token_0, topPool.token_1].find(
              (token) => token.id.toLowerCase() !== CONTRACTS.wshido?.toLowerCase(),
            )
          : poolResult[0]?.token_0;
        if (target) setTokenOutKey(target.id.toLowerCase());
      })
      .catch((cause: unknown) => {
        if (active) setSubgraphError(cause instanceof Error ? cause.message : "Subgraph request failed");
      })
      .finally(() => {
        if (active) setSubgraphLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const tokenOptions = useMemo(() => {
    const wrappedId = CONTRACTS.wshido?.toLowerCase();
    const listed = subgraphTokens
      .filter((token) => token.id.toLowerCase() !== wrappedId)
      .map(toSwapToken)
      .filter((token): token is SwapToken => token !== null);
    const native = nativeToken ? [nativeToken] : [];
    const unique = new Map<string, SwapToken>();
    [...native, ...listed, ...customTokens].forEach((token) => {
      unique.set(tokenKey(token), token);
    });
    return [...unique.values()];
  }, [customTokens, nativeToken, subgraphTokens]);

  const tokenIn = tokenOptions.find((token) => tokenKey(token) === tokenInKey) ?? null;
  const tokenOut = tokenOptions.find((token) => tokenKey(token) === tokenOutKey) ?? null;
  const {
    balance: fromBalance,
    error: fromBalanceError,
    refetch: refreshFromBalance,
  } = useTokenBalance(tokenIn, walletAddress);
  const {
    balance: toBalance,
    error: toBalanceError,
    refetch: refreshToBalance,
  } = useTokenBalance(tokenOut, walletAddress);
  const quoteState = useQuote({ amount, pools, tokenIn, tokenOut });

  useEffect(() => {
    if (status === "success") {
      void refreshFromBalance();
      void refreshToBalance();
    }
  }, [status, refreshFromBalance, refreshToBalance]);

  useEffect(() => {
    const candidate = tokenSearch.trim();
    if (!isAddress(candidate) || attemptedAddress.current.toLowerCase() === candidate.toLowerCase()) return;
    attemptedAddress.current = candidate;
    let active = true;
    setMetadataLoading(true);
    setMetadataError(null);
    void readTokenMetadata(candidate)
      .then((metadata) => {
        if (!active) return;
        const token: SwapToken = metadata;
        setCustomTokens((current) => [
          ...current.filter((item) => item.id.toLowerCase() !== token.id.toLowerCase()),
          token,
        ]);
        setTokenOutKey(tokenKey(token));
      })
      .catch((cause: unknown) => {
        if (active) setMetadataError(cause instanceof Error ? cause.message : "Could not read token metadata on-chain");
      })
      .finally(() => {
        if (active) setMetadataLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tokenSearch]);

  const filteredOptions = tokenOptions.filter((token) => {
    const query = tokenSearch.trim().toLowerCase();
    if (!query || isAddress(query)) return true;
    return `${token.symbol} ${token.name} ${token.id}`.toLowerCase().includes(query);
  });

  const slippageBps = useMemo(() => {
    try {
      const bps = parseUnits(slippage, 2);
      return bps >= 0n && bps <= 5_000n ? bps : null;
    } catch {
      return null;
    }
  }, [slippage]);

  const minimumReceived = quoteState.quote && slippageBps !== null
    ? quoteState.quote.amountOut * (10_000n - slippageBps) / 10_000n
    : null;

  const isPending = ["checking", "approving", "waiting-approval", "confirming", "waiting-swap"].includes(status);
  const impactTone = quoteState.quote?.priceImpactPercent
    ? compareDecimals(quoteState.quote.priceImpactPercent, "3") > 0
      ? "red"
      : compareDecimals(quoteState.quote.priceImpactPercent, "1") > 0
        ? "yellow"
        : "green"
    : "neutral";
  const activeQuote = quoteState.quote;

  function flipTokens() {
    const previousIn = tokenInKey;
    setTokenInKey(tokenOutKey);
    setTokenOutKey(previousIn);
    setAmount("");
    reset();
  }

  function setPercentage(percent: number) {
    if (!fromBalance || !tokenIn) return;
    const part = (fromBalance * BigInt(percent)) / 100n;
    setAmount(formatUnits(part, tokenIn.decimals));
    reset();
  }

  function submitSwap() {
    if (!quoteState.quote || minimumReceived === null || !tokenIn || !tokenOut || slippageBps === null) return;
    void execute({
      amountIn: quoteState.quote.amountIn,
      amountOutMinimum: minimumReceived,
      route: quoteState.quote.route,
      tokenIn,
      tokenOut,
    });
  }

  return (
    <div>
      <PageIntro eyebrow="Shido DEX V3" title="Swap tokens" description="Trade directly on Shido Network using on-chain quotes and your connected wallet." />
      <div className="mx-auto max-w-[920px]">
        {!CONTRACTS_VERIFIED ? (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-400/25 bg-amber-400/5 p-4 text-sm text-amber-200">
            <CircleAlert className="mt-0.5 shrink-0" size={17} />
            <div><p className="font-semibold">{SWAP_DISABLED_MESSAGE}</p><p className="mt-1 text-xs text-amber-200/75">Contract addresses or required factory relationships are not verified. Swap execution and quotes remain disabled.</p></div>
          </div>
        ) : (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/20 bg-accent/5 px-4 py-3 text-xs">
            <span className="text-accent">Mainnet contracts verified · Shido chain 9008</span>
            <Badge tone="green">SwapRouter02 · direct approval</Badge>
          </div>
        )}

        {chainId !== SHIDO_CHAIN_ID && walletAddress ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
            <div><p className="text-sm font-semibold text-amber-200">Switch to Shido</p><p className="mt-1 text-xs text-amber-200/70">Your wallet is connected to chain {chainId}.</p></div>
            <Button onClick={() => switchChain({ chainId: SHIDO_CHAIN_ID })} disabled={switching}>{switching ? "Switching…" : "Switch network"}</Button>
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-[1fr_0.85fr]">
          <Panel className="overflow-hidden">
            <PanelHeading
              title="Trade"
              detail="Prices and routes are quoted against live V3 pools"
              action={<Button variant="ghost" size="icon" aria-label="Slippage setting"><Settings2 size={17} /></Button>}
            />
            <div className="space-y-2 p-4 sm:p-5">
              <div className="rounded-2xl border border-line bg-[#0b1015] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <label htmlFor="amount-in" className="text-xs text-muted">You pay</label>
                  <span className="text-[11px] text-muted">
                    Balance: {fromBalance !== null && tokenIn ? formatDecimal(formatUnits(fromBalance, tokenIn.decimals), 6) : "—"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    id="amount-in"
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) => { setAmount(event.target.value); reset(); }}
                    placeholder="0.0"
                    className="min-w-0 flex-1 bg-transparent text-2xl font-semibold text-white outline-none placeholder:text-muted/40 sm:text-3xl"
                  />
                  <select value={tokenInKey} onChange={(event) => { setTokenInKey(event.target.value); reset(); }} aria-label="From token" className="max-w-[155px] rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm font-semibold text-white outline-none">
                    {filteredOptions.map((token) => <option key={tokenKey(token)} value={tokenKey(token)}>{token.symbol}</option>)}
                  </select>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[25, 50, 75, 100].map((value) => <button key={value} onClick={() => setPercentage(value)} className="rounded-lg border border-line px-2.5 py-1 text-[10px] text-muted hover:border-accent/40 hover:text-white">{value === 100 ? "Max" : `${value}%`}</button>)}
                </div>
              </div>
              <div className="relative z-10 -my-5 flex justify-center">
                <button onClick={flipTokens} aria-label="Flip tokens" className="grid h-10 w-10 place-items-center rounded-xl border-4 border-panel bg-panel-2 text-muted transition hover:text-accent"><ArrowDown size={16} /></button>
              </div>
              <div className="rounded-2xl border border-line bg-[#0b1015] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs text-muted">You receive</span>
                  <span className="text-[11px] text-muted">Balance: {toBalance !== null && tokenOut ? formatDecimal(formatUnits(toBalance, tokenOut.decimals), 6) : "—"}</span>
                </div>
                <div className="flex items-center gap-3">
                  <p className="min-w-0 flex-1 truncate text-2xl font-semibold text-white sm:text-3xl">{quoteState.loading ? "…" : quoteState.quote ? formatDecimal(quoteState.quote.amountOutFormatted, 8) : "0.0"}</p>
                  <select value={tokenOutKey} onChange={(event) => { setTokenOutKey(event.target.value); reset(); }} aria-label="To token" className="max-w-[155px] rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm font-semibold text-white outline-none">
                    {filteredOptions.map((token) => <option key={tokenKey(token)} value={tokenKey(token)}>{token.symbol}</option>)}
                  </select>
                </div>
                <p className="mt-3 text-[11px] text-muted">{quoteState.quote && tokenOut ? `${quoteState.quote.amountOutFormatted} ${tokenOut.symbol} expected` : "Quote appears when an amount and route are available."}</p>
              </div>

              <label className="block pt-3">
                <span className="mb-2 block text-xs text-muted">Search token or paste ERC-20 address</span>
                <span className="relative block">
                  {metadataLoading ? <LoaderCircle size={14} className="absolute left-3 top-1/2 -translate-y-1/2 animate-spin text-accent" /> : <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />}
                  <input value={tokenSearch} onChange={(event) => { attemptedAddress.current = ""; setTokenSearch(event.target.value); }} placeholder="Symbol, name, or 0x address" className="h-10 w-full rounded-xl border border-line bg-panel-2 pl-9 pr-3 text-xs text-white outline-none focus:border-accent/50" />
                </span>
              </label>
              {metadataError ? <p className="text-xs text-red-300">{metadataError}</p> : null}
              {metadataLoading ? <p className="text-[11px] text-muted">Reading token name, symbol, and decimals from Shido RPC…</p> : null}
              {fromBalanceError || toBalanceError ? <p className="text-[11px] text-amber-300">Balance read failed: {fromBalanceError ?? toBalanceError}</p> : null}

              <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <span className="inline-flex items-center gap-1"><Settings2 size={13} /> Slippage</span>
                  <input inputMode="decimal" value={slippage} onChange={(event) => setSlippage(event.target.value)} aria-label="Slippage tolerance percentage" className="w-16 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-accent/50" />
                  <span>%</span>
                </div>
                {slippageBps === null ? <span className="text-[10px] text-red-300">Use 0–50%</span> : <span className="text-[10px] text-muted">20 minute deadline</span>}
              </div>

              {quoteState.error ? <p className="rounded-lg border border-amber-400/15 bg-amber-400/5 p-3 text-xs text-amber-200">{quoteState.error}</p> : null}
              {swapError ? <p className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-xs text-red-200">{swapError}</p> : null}
              {approvalHash ? <p className="text-[11px] text-muted">Approval transaction: <a className="font-mono text-accent hover:underline" href={`https://shidoscan.net/tx/${approvalHash}`} target="_blank" rel="noreferrer">{approvalHash.slice(0, 10)}…</a></p> : null}

              {walletAddress ? (
                <div className="space-y-2">
                  <Button
                    variant="primary"
                    className="h-12 w-full text-sm"
                    disabled={!CONTRACTS_VERIFIED || chainId !== SHIDO_CHAIN_ID || !activeQuote || minimumReceived === null || slippageBps === null || isPending || !tokenIn || !tokenOut}
                    onClick={submitSwap}
                  >
                    {isPending ? <LoaderCircle size={16} className="animate-spin" /> : status === "success" ? <CheckCircle2 size={16} /> : null}
                    {statusLabel(status)}
                  </Button>
                  {status === "success" && transactionHash ? <div className="rounded-xl border border-accent/20 bg-accent/5 p-3 text-center text-xs text-accent"><CheckCircle2 size={14} className="mr-1 inline" /> Swap successful · <a href={`https://shidoscan.net/tx/${transactionHash}`} target="_blank" rel="noreferrer" className="underline">View transaction</a></div> : null}
                </div>
              ) : (
                <div className="flex justify-center rounded-xl border border-line bg-panel-2 p-2"><ConnectButton showBalance={false} chainStatus="icon" /></div>
              )}
            </div>
          </Panel>

          <div className="space-y-5">
            <Panel className="overflow-hidden">
              <PanelHeading title="Quote details" detail="Calculated from the best on-chain quote among liquid candidate routes" />
              <div className="divide-y divide-line px-5">
                <div className="flex justify-between gap-4 py-4 text-xs"><span className="text-muted">Expected output</span><span className="text-right text-white">{quoteState.quote && tokenOut ? `${formatDecimal(quoteState.quote.amountOutFormatted, 8)} ${tokenOut.symbol}` : "—"}</span></div>
                <div className="flex justify-between gap-4 py-4 text-xs"><span className="text-muted">Minimum received</span><span className="text-right text-white">{minimumReceived !== null && tokenOut ? `${formatDecimal(formatUnits(minimumReceived, tokenOut.decimals), 8)} ${tokenOut.symbol}` : "—"}</span></div>
                <div className="flex justify-between gap-4 py-4 text-xs"><span className="text-muted">Price impact</span>{quoteState.quote?.priceImpactPercent ? <Badge tone={impactTone}>{formatDecimal(quoteState.quote.priceImpactPercent, 2)}%</Badge> : <span className="text-white">—</span>}</div>
                <div className="flex justify-between gap-4 py-4 text-xs"><span className="text-muted">Pool fee(s)</span><span className="text-right text-white">{activeQuote ? activeQuote.route.pools.map((pool) => `${formatDecimal(divideDecimals(pool.fee_tier, "10000"), 2)}%`).join(" / ") : "—"}</span></div>
                <div className="py-4 text-xs">
                  <p className="mb-2 text-muted">Route</p>
                  <p className="break-words font-medium text-white">{activeQuote ? activeQuote.route.tokens.map((token, index) => {
                    const display = tokenIn?.isNative && index === 0 ? tokenIn.symbol : tokenOut?.isNative && index === activeQuote.route.tokens.length - 1 ? tokenOut.symbol : token.symbol;
                    return `${index ? " → " : ""}${display}`;
                  }).join("") : "—"}</p>
                </div>
              </div>
            </Panel>

            <Panel className="overflow-hidden">
              <PanelHeading title="Token discovery" detail="Any address is verified via on-chain metadata before it can be selected." />
              <div className="p-5">
                <DataState loading={subgraphLoading} error={subgraphError} empty={!subgraphTokens.length && !subgraphLoading && !subgraphError} emptyMessage="No live pool tokens are available." />
                {subgraphTokens.length ? <p className="text-xs leading-5 text-muted">Token options are drawn from live pool data. Pasted ERC-20 addresses are read directly for their symbol, name, and decimals. Balance and allowance reads use Shido RPC.</p> : null}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Badge tone="green">Chain 9008</Badge>
                  <Badge>{CONTRACTS.factory ? "Verified V3 factory" : "Factory unavailable"}</Badge>
                  <Badge>Router02 · ERC-20 approve</Badge>
                </div>
                {quoteState.quote ? <p className="mt-4 text-[11px] text-muted">Best path selected from {quoteState.quote.route.pools.length} pool hop(s); candidate pools ranked by reported TVL, then quoted on-chain.</p> : null}
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}
