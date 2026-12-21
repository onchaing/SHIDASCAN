"use client";

import { useEffect, useMemo, useState } from "react";
import {
  createPublicClient,
  webSocket,
  type Address,
  type Abi,
} from "viem";
import { RPC_WS_URL, shido } from "@/lib/chain";

const swapEventAbi = [
  {
    type: "event",
    name: "Swap",
    anonymous: false,
    inputs: [
      { indexed: true, name: "sender", type: "address" },
      { indexed: true, name: "recipient", type: "address" },
      { indexed: false, name: "amount0", type: "int256" },
      { indexed: false, name: "amount1", type: "int256" },
      { indexed: false, name: "sqrtPriceX96", type: "uint160" },
      { indexed: false, name: "liquidity", type: "uint128" },
      { indexed: false, name: "tick", type: "int24" },
    ],
  },
] as const satisfies Abi;

export function useLivePools(
  addresses: string[],
  refresh: () => Promise<void>,
) {
  const [connectedKey, setConnectedKey] = useState("");
  const [sqrtPrices, setSqrtPrices] = useState<Record<string, string>>({});
  const addressesKey = useMemo(
    () => addresses.filter((value) => /^0x[0-9a-fA-F]{40}$/.test(value)).join(","),
    [addresses],
  );

  useEffect(() => {
    const activeAddresses = addressesKey
      ? (addressesKey.split(",") as Address[])
      : [];
    let active = true;
    let stopWatching: Array<() => void> = [];
    let client: ReturnType<typeof createPublicClient> | undefined;

    if (activeAddresses.length) {
      try {
        client = createPublicClient({
          chain: shido,
          transport: webSocket(RPC_WS_URL, {
            retryCount: 6,
            retryDelay: 1_000,
          }),
        });
        void client
          .getBlockNumber()
          .then(() => {
            if (!active || !client) return;
            setConnectedKey(addressesKey);
            stopWatching = activeAddresses.map((address) =>
              client!.watchEvent({
                address,
                events: swapEventAbi,
                onLogs: (logs) => {
                  const latest = logs.at(-1);
                  const sqrtPriceX96 = latest?.args?.sqrtPriceX96;
                  if (typeof sqrtPriceX96 === "bigint") {
                    setSqrtPrices((current) => ({
                      ...current,
                      [address.toLowerCase()]: sqrtPriceX96.toString(),
                    }));
                  }
                  void refresh();
                },
                onError: () => {
                  if (active) setConnectedKey("");
                },
              }),
            );
          })
          .catch((cause: unknown) => {
            if (active) {
              console.warn("Shido WebSocket failed to connect; polling remains active.", cause);
            }
          });
      } catch (cause) {
        console.warn("Shido WebSocket setup failed; polling remains active.", cause);
      }
    }

    const timer = window.setInterval(() => {
      void refresh();
    }, 5_000);

    return () => {
      active = false;
      window.clearInterval(timer);
      stopWatching.forEach((stop) => stop());
      if (client) void client.transport.close();
    };
  }, [addressesKey, refresh]);

  return {
    status: addressesKey && connectedKey === addressesKey ? "live" : "disconnected",
    sqrtPrices,
  } as const;
}
