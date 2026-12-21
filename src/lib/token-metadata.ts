import { getAddress, isAddress, type Address } from "viem";
import { erc20Abi } from "@/lib/abis";
import { publicClient } from "@/lib/public-client";

export interface TokenMetadata {
  id: Address;
  name: string;
  symbol: string;
  decimals: number;
  isNative: false;
}

export async function readTokenMetadata(
  value: string,
): Promise<TokenMetadata> {
  if (!isAddress(value)) throw new Error("Enter a valid ERC-20 address");
  const address = getAddress(value);
  const [name, symbol, decimals] = await Promise.all([
    publicClient.readContract({
      address,
      abi: erc20Abi,
      functionName: "name",
    }),
    publicClient.readContract({
      address,
      abi: erc20Abi,
      functionName: "symbol",
    }),
    publicClient.readContract({
      address,
      abi: erc20Abi,
      functionName: "decimals",
    }),
  ]);
  if (!symbol.trim()) throw new Error("Token returned an empty symbol");
  return {
    id: address,
    name: name.trim() || symbol,
    symbol: symbol.trim(),
    decimals,
    isNative: false,
  };
}
