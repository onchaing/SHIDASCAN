"use client";

import { useSyncExternalStore } from "react";
import {
  getSubgraphSourceStatus,
  subscribeToSubgraphSourceStatus,
} from "@/lib/subgraph";

export function SubgraphSourceNotice({ liveMessage }: { liveMessage: string }) {
  const status = useSyncExternalStore(
    subscribeToSubgraphSourceStatus,
    getSubgraphSourceStatus,
    getSubgraphSourceStatus,
  );

  if (status.mode === "idle" || status.mode === "live") {
    return <span className="subgraph-source-notice">{liveMessage}</span>;
  }

  if (status.mode === "error") {
    return (
      <span className="subgraph-source-notice is-error" role="status">
        Subgraph request failed: {status.message}
      </span>
    );
  }

  const exportedAt = status.exportedAt
    ? new Date(status.exportedAt).toLocaleString()
    : "timestamp unavailable";

  return (
    <span
      className="subgraph-source-notice"
      title={`Live subgraph request failed: ${status.directError}. Snapshot limits: 100 pools, 1,000 network swaps, 30 days of pool history, and 7 days of token history.`}
    >
      DEX snapshot · {exportedAt}
      {status.latestBlock ? ` · indexed at block ${status.latestBlock}` : ""}
      {" · "}top 100 pools / latest 1,000 swaps · refreshed on site build
    </span>
  );
}
