"use client";

import { useSyncExternalStore } from "react";
import {
  getSubgraphSourceStatus,
  subscribeToSubgraphSourceStatus,
} from "@/lib/subgraph";

export function SubgraphSourceNotice() {
  const status = useSyncExternalStore(
    subscribeToSubgraphSourceStatus,
    getSubgraphSourceStatus,
    getSubgraphSourceStatus,
  );

  if (status.mode === "idle" || status.mode === "live") return null;

  if (status.mode === "error") {
    return (
      <aside className="subgraph-source-notice is-error" role="status">
        DEX data source unavailable: {status.message}
      </aside>
    );
  }

  const exportedAt = status.exportedAt
    ? new Date(status.exportedAt).toLocaleString()
    : "timestamp unavailable";

  return (
    <aside
      className="subgraph-source-notice"
      role="status"
      title={`Live subgraph request failed: ${status.directError}`}
    >
      DEX snapshot from {exportedAt}
      {status.latestBlock ? ` · indexed at block ${status.latestBlock}` : ""}
      {" · "}up to 100 pools and 1,000 recent swaps; refreshed on site build.
    </aside>
  );
}
