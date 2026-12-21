"use client";

import { useEffect, useState } from "react";
import {
  formatUnits,
  getAddress,
  isAddress,
  parseUnits,
} from "viem";
import { CONTRACTS, CONTRACTS_VERIFIED } from "@/lib/contracts";
import { quoterV2Abi } from "@/lib/abis";
import { publicClient } from "@/lib/public-client";
import { getPriceImpactPercent } from "@/lib/price-math";
import { findCandidateRoutes, type SwapRoute } from "@/lib/routing";
import type { SubgraphPool } from "@/lib/subgraph";

export interface SwapToken {
  id: string;
  symbol: string;
  name: string;
  decimals: number;
  isNative: boolean;
}

export interface QuoteResult {
  amountIn: bigint;
  amountOut: bigint;
  amountOutFormatted: string;
  priceImpactPercent: string | null;
  route: SwapRoute;
}

const Q192 = 1n << 192n;

async function quoteRoute(
  route: SwapRoute,
  amountIn: bigint,
): Promise<bigint> {
  const tokenIn = route.tokens[0]?.id;
  const tokenOut = route.tokens.at(-1)?.id;
  if (!tokenIn || !tokenOut || !isAddress(tokenIn) || !isAddress(tokenOut)) {
    throw new Error("Route contains an invalid token address");
  }
  const inputAddress = getAddress(tokenIn);
  const outputAddress = getAddress(tokenOut);
  if (!CONTRACTS.quoterV2) throw new Error("QuoterV2 is not configured");

  if (route.pools.length === 1) {
    const pool = route.pools[0];
    if (!pool) throw new Error("Route has no pool");
    const result = await publicClient.simulateContract({
      address: CONTRACTS.quoterV2,
      abi: quoterV2Abi,
      functionName: "quoteExactInputSingle",
      args: [
        {
          tokenIn: inputAddress,
          tokenOut: outputAddress,
          amountIn,
          fee: Number(pool.fee_tier),
          sqrtPriceLimitX96: 0n,
        },
      ],
    });
    return result.result[0];
  }

  const encoded = route.tokens.reduce((value, token, index) => {
    if (!isAddress(token.id)) {
      throw new Error("Route contains an invalid token address");
    }
    if (index === 0) return `0x${getAddress(token.id).slice(2)}`;
    const previousPool = route.pools[index - 1];
    if (!previousPool) {
      throw new Error("Route contains an invalid pool or token address");
    }
    const fee = BigInt(previousPool.fee_tier);
    if (fee < 0n || fee > 0xffffffn) {
      throw new Error("Route contains an unsupported pool fee tier");
    }
    return `${value}${fee.toString(16).padStart(6, "0")}${getAddress(token.id).slice(2)}`;
  }, "");
  const result = await publicClient.simulateContract({
    address: CONTRACTS.quoterV2,
    abi: quoterV2Abi,
    functionName: "quoteExactInput",
    args: [encoded as `0x${string}`, amountIn],
  });
  return result.result[0];
}

function calculateSpotOutput(
  route: SwapRoute,
  amountIn: bigint,
): bigint {
  let amount = amountIn;
  for (let index = 0; index < route.pools.length; index += 1) {
    const pool = route.pools[index];
    const tokenIn = route.tokens[index];
    const tokenOut = route.tokens[index + 1];
    if (!pool || !tokenIn || !tokenOut) return 0n;
    const sqrtPriceX96 = BigInt(pool.sqrt_price);
    if (sqrtPriceX96 <= 0n) return 0n;
    const sqrtPriceSquared = sqrtPriceX96 * sqrtPriceX96;
    const inputIsToken0 =
      tokenIn.id.toLowerCase() === pool.token_0.id.toLowerCase();
    const outputIsToken0 =
      tokenOut.id.toLowerCase() === pool.token_0.id.toLowerCase();
    if (inputIsToken0 === outputIsToken0) return 0n;
    amount = inputIsToken0
      ? amount * sqrtPriceSquared / Q192
      : amount * Q192 / sqrtPriceSquared;
  }
  return amount;
}

export function useQuote({
  amount,
  pools,
  tokenIn,
  tokenOut,
}: {
  amount: string;
  pools: SubgraphPool[];
  tokenIn: SwapToken | null;
  tokenOut: SwapToken | null;
}) {
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let quoteTimer: number | undefined;
    const startTimer = window.setTimeout(() => {
      setQuote(null);
      setError(null);
      if (!amount || !tokenIn || !tokenOut || tokenIn.id === tokenOut.id) {
        setLoading(false);
        return;
      }
      if (!CONTRACTS_VERIFIED || !CONTRACTS.quoterV2) {
        setLoading(false);
        setError("Router not verified for mainnet yet");
        return;
      }

      let amountIn: bigint;
      try {
        amountIn = parseUnits(amount, tokenIn.decimals);
        if (amountIn <= 0n) throw new Error("Enter an amount greater than zero");
      } catch (cause) {
        setLoading(false);
        setError(cause instanceof Error ? cause.message : "Invalid amount");
        return;
      }

      setLoading(true);
      quoteTimer = window.setTimeout(() => {
        const routes = findCandidateRoutes(pools, tokenIn.id, tokenOut.id).slice(0, 8);
        if (!routes.length) {
          setError("No pool route found for this token pair");
          setLoading(false);
          return;
        }
        void Promise.allSettled(routes.map((route) => quoteRoute(route, amountIn)))
          .then((results) => {
            if (!active) return;
            let best: QuoteResult | null = null;
            results.forEach((result, index) => {
              const route = routes[index];
              if (result.status !== "fulfilled" || !route) return;
              if (!best || result.value > best.amountOut) {
                const spotOutput = calculateSpotOutput(route, amountIn);
                best = {
                  amountIn,
                  amountOut: result.value,
                  amountOutFormatted: formatUnits(result.value, tokenOut.decimals),
                  priceImpactPercent: getPriceImpactPercent(
                    spotOutput,
                    result.value,
                  ),
                  route,
                };
              }
            });
            if (!best) {
              const failed = results.find(
                (result): result is PromiseRejectedResult =>
                  result.status === "rejected",
              );
              setError(
                failed?.reason instanceof Error
                  ? failed.reason.message
                  : "No route could be quoted on-chain",
              );
              return;
            }
            setQuote(best);
          })
          .catch((cause: unknown) => {
            if (active) setError(cause instanceof Error ? cause.message : "Quote failed");
          })
          .finally(() => {
            if (active) setLoading(false);
          });
      }, 350);
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(startTimer);
      if (quoteTimer !== undefined) window.clearTimeout(quoteTimer);
    };
  }, [amount, pools, tokenIn, tokenOut]);

  return { quote, loading, error };
}
