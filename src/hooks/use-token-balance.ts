"use client";

import { isAddress, type Address } from "viem";
import { useBalance, useReadContract } from "wagmi";
import { erc20Abi } from "@/lib/abis";
import { CONTRACTS } from "@/lib/contracts";
import { SHIDO_CHAIN_ID } from "@/lib/chain";
import type { SwapToken } from "@/hooks/use-quote";

export function useTokenBalance(
  token: SwapToken | null,
  account: Address | undefined,
) {
  const nativeBalance = useBalance({
    address: account,
    chainId: SHIDO_CHAIN_ID,
    query: { enabled: Boolean(account && token?.isNative) },
  });
  const tokenAddress =
    token && isAddress(token.id) ? (token.id as Address) : CONTRACTS.wshido;
  const tokenBalance = useReadContract({
    address: tokenAddress,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: account ? [account] : undefined,
    chainId: SHIDO_CHAIN_ID,
    query: { enabled: Boolean(account && token && !token.isNative && tokenAddress) },
  });

  if (!token || !account) {
    return {
      balance: null,
      isLoading: false,
      error: null,
      refetch: async () => undefined,
    };
  }
  if (token.isNative) {
    return {
      balance: nativeBalance.data?.value ?? null,
      isLoading: nativeBalance.isLoading,
      error: nativeBalance.error?.message ?? null,
      refetch: nativeBalance.refetch,
    };
  }
  return {
    balance: tokenBalance.data ?? null,
    isLoading: tokenBalance.isLoading,
    error: tokenBalance.error?.message ?? null,
    refetch: tokenBalance.refetch,
  };
}
