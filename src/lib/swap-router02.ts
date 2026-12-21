import {
  encodeFunctionData,
  getAddress,
  isAddress,
  type Address,
  type Hex,
} from "viem";
import type { SwapRoute } from "@/lib/routing";

export const swapRouter02Abi = [
  {
    type: "function",
    name: "exactInputSingle",
    stateMutability: "payable",
    inputs: [
      {
        type: "tuple",
        name: "params",
        components: [
          { type: "address", name: "tokenIn" },
          { type: "address", name: "tokenOut" },
          { type: "uint24", name: "fee" },
          { type: "address", name: "recipient" },
          { type: "uint256", name: "amountIn" },
          { type: "uint256", name: "amountOutMinimum" },
          { type: "uint160", name: "sqrtPriceLimitX96" },
        ],
      },
    ],
    outputs: [{ type: "uint256", name: "amountOut" }],
  },
  {
    type: "function",
    name: "exactInput",
    stateMutability: "payable",
    inputs: [
      {
        type: "tuple",
        name: "params",
        components: [
          { type: "bytes", name: "path" },
          { type: "address", name: "recipient" },
          { type: "uint256", name: "amountIn" },
          { type: "uint256", name: "amountOutMinimum" },
        ],
      },
    ],
    outputs: [{ type: "uint256", name: "amountOut" }],
  },
] as const;

export const swapRouter02MulticallAbi = [
  {
    type: "function",
    name: "multicall",
    stateMutability: "payable",
    inputs: [
      { type: "uint256", name: "deadline" },
      { type: "bytes[]", name: "data" },
    ],
    outputs: [{ type: "bytes[]", name: "" }],
  },
] as const;

const unwrapWethAbi = [
  {
    type: "function",
    name: "unwrapWETH9",
    stateMutability: "payable",
    inputs: [
      { type: "uint256", name: "amountMinimum" },
      { type: "address", name: "recipient" },
    ],
    outputs: [],
  },
] as const;

export interface Router02SwapParams {
  route: SwapRoute;
  amountIn: bigint;
  amountOutMinimum: bigint;
  recipient: Address;
  routerAddress: Address;
  nativeInput: boolean;
  nativeOutput: boolean;
}

function encodePath(route: SwapRoute): Hex {
  if (route.tokens.length !== route.pools.length + 1) {
    throw new Error("Route token and pool counts do not match");
  }
  const firstToken = route.tokens[0]?.id;
  if (!firstToken || !isAddress(firstToken)) {
    throw new Error("Route has no valid input token");
  }
  let encoded = firstToken.slice(2);
  for (const [index, pool] of route.pools.entries()) {
    const fee = BigInt(pool.fee_tier);
    if (fee < 0n || fee > 0xffffffn) {
      throw new Error(`Unsupported pool fee tier: ${pool.fee_tier}`);
    }
    const nextToken = route.tokens[index + 1]?.id;
    if (!nextToken || !isAddress(nextToken)) {
      throw new Error("Route is missing a valid output token");
    }
    encoded += fee.toString(16).padStart(6, "0");
    encoded += getAddress(nextToken).slice(2);
  }
  return `0x${encoded}` as Hex;
}

export function encodeRouter02Swap(params: Router02SwapParams): Hex[] {
  const { route } = params;
  const tokenInValue = route.tokens[0]?.id;
  const tokenOutValue = route.tokens.at(-1)?.id;
  const pool = route.pools[0];
  if (
    !tokenInValue ||
    !tokenOutValue ||
    !isAddress(tokenInValue) ||
    !isAddress(tokenOutValue) ||
    !pool
  ) {
    throw new Error("Cannot encode a swap without a complete route");
  }
  const tokenIn: Address = getAddress(tokenInValue);
  const tokenOut: Address = getAddress(tokenOutValue);

  const recipient = params.nativeOutput ? params.routerAddress : params.recipient;
  const swapData =
    route.pools.length === 1
      ? encodeFunctionData({
          abi: swapRouter02Abi,
          functionName: "exactInputSingle",
          args: [
            {
              tokenIn,
              tokenOut,
              fee: Number(pool.fee_tier),
              recipient,
              amountIn: params.amountIn,
              amountOutMinimum: params.amountOutMinimum,
              sqrtPriceLimitX96: 0n,
            },
          ],
        })
      : encodeFunctionData({
          abi: swapRouter02Abi,
          functionName: "exactInput",
          args: [
            {
              path: encodePath(route),
              recipient,
              amountIn: params.amountIn,
              amountOutMinimum: params.amountOutMinimum,
            },
          ],
        });

  if (!params.nativeOutput) return [swapData];
  const unwrapData = encodeFunctionData({
    abi: unwrapWethAbi,
    functionName: "unwrapWETH9",
    args: [params.amountOutMinimum, params.recipient],
  });
  return [swapData, unwrapData];
}
