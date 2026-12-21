import { defineChain } from "viem";

export const SHIDO_CHAIN_ID = 9008;

export const RPC_HTTP_URLS = [
  "https://evm.shidoscan.net",
  "https://9008.rpc.thirdweb.com",
  "https://lb.routeme.sh/rpc/evm/9008",
] as const;

export const RPC_WS_URL =
  process.env.NEXT_PUBLIC_SHIDO_RPC_WS || "wss://wss.shidoscan.net";

export const shido = defineChain({
  id: SHIDO_CHAIN_ID,
  name: "Shido",
  nativeCurrency: {
    name: "Shido",
    symbol: "SHIDO",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: [...RPC_HTTP_URLS],
      webSocket: [RPC_WS_URL],
    },
  },
  blockExplorers: {
    default: {
      name: "ShidoScan",
      url: "https://shidoscan.net",
    },
  },
});
