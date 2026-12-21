"use client";

import { useCallback, useState } from "react";
import {
  getAddress,
  isAddress,
  type Hex,
} from "viem";
import { useAccount, useWriteContract } from "wagmi";
import { CONTRACTS, CONTRACTS_VERIFIED } from "@/lib/contracts";
import { erc20Abi } from "@/lib/abis";
import { publicClient } from "@/lib/public-client";
import type { SwapRoute } from "@/lib/routing";
import {
  encodeRouter02Swap,
  swapRouter02MulticallAbi,
} from "@/lib/swap-router02";
import type { SwapToken } from "@/hooks/use-quote";

export type SwapStatus =
  | "idle"
  | "checking"
  | "approving"
  | "waiting-approval"
  | "confirming"
  | "waiting-swap"
  | "success"
  | "error";

function errorText(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : String(cause);
  if (/user rejected|user denied|rejected the request/i.test(message)) {
    return "Transaction was rejected in your wallet";
  }
  if (/insufficient funds/i.test(message)) return "Not enough SHIDO for this transaction's amount and gas";
  if (/revert|execution reverted/i.test(message)) return "The transaction reverted. Refresh the quote and try again.";
  return message;
}

export function useSwap() {
  const { address: accountAddress } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const [status, setStatus] = useState<SwapStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [transactionHash, setTransactionHash] = useState<Hex | null>(null);
  const [approvalHash, setApprovalHash] = useState<Hex | null>(null);

  const execute = useCallback(
    async ({
      amountIn,
      amountOutMinimum,
      route,
      tokenIn,
      tokenOut,
    }: {
      amountIn: bigint;
      amountOutMinimum: bigint;
      route: SwapRoute;
      tokenIn: SwapToken;
      tokenOut: SwapToken;
    }) => {
      setError(null);
      setTransactionHash(null);
      setApprovalHash(null);
      if (!accountAddress) {
        setError("Connect a wallet before swapping");
        setStatus("error");
        return;
      }
      if (!CONTRACTS_VERIFIED || !CONTRACTS.swapRouter) {
        setError("Router not verified for mainnet yet");
        setStatus("error");
        return;
      }
      if (!isAddress(tokenIn.id) || !isAddress(tokenOut.id)) {
        setError("A token address is invalid");
        setStatus("error");
        return;
      }

      try {
        setStatus("checking");
        if (!tokenIn.isNative) {
          const allowance = await publicClient.readContract({
            address: getAddress(tokenIn.id),
            abi: erc20Abi,
            functionName: "allowance",
            args: [accountAddress, CONTRACTS.swapRouter],
          });
          if (allowance < amountIn) {
            setStatus("approving");
            const hash = await writeContractAsync({
              address: getAddress(tokenIn.id),
              abi: erc20Abi,
              functionName: "approve",
              args: [CONTRACTS.swapRouter, amountIn],
            });
            setApprovalHash(hash);
            setStatus("waiting-approval");
            const approvalReceipt = await publicClient.waitForTransactionReceipt({ hash });
            if (approvalReceipt.status !== "success") {
              throw new Error("Token approval transaction reverted");
            }
          }
        }

        const calldata = encodeRouter02Swap({
          route,
          amountIn,
          amountOutMinimum,
          recipient: accountAddress,
          routerAddress: CONTRACTS.swapRouter,
          nativeInput: tokenIn.isNative,
          nativeOutput: tokenOut.isNative,
        });
        const deadline = BigInt(Math.floor(Date.now() / 1000) + 20 * 60);
        setStatus("confirming");
        const hash = await writeContractAsync({
          address: CONTRACTS.swapRouter,
          abi: swapRouter02MulticallAbi,
          functionName: "multicall",
          args: [deadline, calldata],
          value: tokenIn.isNative ? amountIn : 0n,
        });
        setTransactionHash(hash);
        setStatus("waiting-swap");
        const receipt = await publicClient.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") {
          throw new Error("Swap transaction reverted");
        }
        setStatus("success");
      } catch (cause) {
        setError(errorText(cause));
        setStatus("error");
      }
    },
    [accountAddress, writeContractAsync],
  );

  const reset = useCallback(() => {
    setStatus("idle");
    setError(null);
    setTransactionHash(null);
    setApprovalHash(null);
  }, []);

  return { execute, status, error, transactionHash, approvalHash, reset };
}
