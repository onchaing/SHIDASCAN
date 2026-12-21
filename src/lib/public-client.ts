import { createPublicClient, fallback, http } from "viem";
import { RPC_HTTP_URLS, shido } from "@/lib/chain";

export const publicClient = createPublicClient({
  chain: shido,
  transport: fallback(RPC_HTTP_URLS.map((url) => http(url))),
});
