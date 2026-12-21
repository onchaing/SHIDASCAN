import { compareDecimals } from "@/lib/price-math";
import type { SubgraphPool, SubgraphToken } from "@/lib/subgraph";

export interface SwapRoute {
  tokens: SubgraphToken[];
  pools: SubgraphPool[];
  liquidityUsd: string;
}

const STABLE_SYMBOLS = new Set(["USDC", "USDT", "DAI"]);

function isPreferredIntermediate(token: SubgraphToken): number {
  if (token.symbol.toUpperCase() === "WSHIDO") return 0;
  if (STABLE_SYMBOLS.has(token.symbol.toUpperCase())) return 1;
  return 2;
}

function routeLiquidity(pools: SubgraphPool[]): string {
  return pools.reduce((lowest, pool) =>
    compareDecimals(pool.total_value_locked_usd, lowest) < 0
      ? pool.total_value_locked_usd
      : lowest,
  pools[0]?.total_value_locked_usd ?? "0");
}

export function findCandidateRoutes(
  pools: SubgraphPool[],
  tokenIn: string,
  tokenOut: string,
  maxHops = 3,
): SwapRoute[] {
  const start = tokenIn.toLowerCase();
  const target = tokenOut.toLowerCase();
  if (!start || !target || start === target) return [];

  const routes: SwapRoute[] = [];
  const maximumCandidates = 128;
  const visit = (
    current: SubgraphToken,
    pathTokens: SubgraphToken[],
    pathPools: SubgraphPool[],
  ) => {
    if (pathPools.length >= maxHops || routes.length >= maximumCandidates) return;
    for (const pool of pools) {
      if (routes.length >= maximumCandidates) break;
      const id0 = pool.token_0.id.toLowerCase();
      const id1 = pool.token_1.id.toLowerCase();
      const currentId = current.id.toLowerCase();
      const next =
        id0 === currentId
          ? pool.token_1
          : id1 === currentId
            ? pool.token_0
            : null;
      if (!next || pathPools.some((used) => used.id === pool.id)) continue;
      if (pathTokens.some((used) => used.id.toLowerCase() === next.id.toLowerCase())) {
        continue;
      }

      const nextTokens = [...pathTokens, next];
      const nextPools = [...pathPools, pool];
      if (next.id.toLowerCase() === target) {
        routes.push({
          tokens: nextTokens,
          pools: nextPools,
          liquidityUsd: routeLiquidity(nextPools),
        });
      } else {
        visit(next, nextTokens, nextPools);
      }
    }
  };

  const startingToken = pools
    .flatMap((pool) => [pool.token_0, pool.token_1])
    .find((token) => token.id.toLowerCase() === start);
  if (!startingToken) return [];
  visit(startingToken, [startingToken], []);

  return routes.sort((left, right) => {
    const liquidityOrder = compareDecimals(right.liquidityUsd, left.liquidityUsd);
    if (liquidityOrder) return liquidityOrder;
    if (left.pools.length !== right.pools.length) {
      return left.pools.length - right.pools.length;
    }
    const leftPreference = left.tokens
      .slice(1, -1)
      .reduce((score, token) => score + isPreferredIntermediate(token), 0);
    const rightPreference = right.tokens
      .slice(1, -1)
      .reduce((score, token) => score + isPreferredIntermediate(token), 0);
    return leftPreference - rightPreference;
  });
}
