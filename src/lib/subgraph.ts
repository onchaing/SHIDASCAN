export const SUBGRAPH_URL =
  "https://prod-v2-graph-node.shidoscan.com/subgraphs/name/shido/mainnet";

export interface SubgraphToken {
  id: string;
  symbol: string;
  name: string;
  decimals: string;
  total_supply: string;
  volume_usd: string;
  derived_eth: string;
  total_value_locked_usd: string;
  tx_count: string;
  pool_count: string;
}

export interface TokenDayData {
  date: number;
  price_usd: string;
}

export interface MarketToken extends SubgraphToken {
  token_day_data: TokenDayData[];
}

export interface SubgraphPool {
  id: string;
  token_0: SubgraphToken;
  token_1: SubgraphToken;
  fee_tier: string;
  liquidity: string;
  sqrt_price: string;
  token_0_price: string;
  token_1_price: string;
  volume_usd: string;
  total_value_locked_usd: string;
  tx_count: string;
  pool_day_data: PoolDayData[];
}

export interface PoolDayData {
  date: number;
  sqrt_price: string;
  tvl_usd: string;
  volume_usd: string;
  token_0_price?: string;
  token_1_price?: string;
}

export interface SubgraphSwap {
  id: string;
  transaction: { id: string };
  timestamp: string;
  origin: string;
  sender: string;
  recipient: string;
  amount_0: string;
  amount_1: string;
  amount_usd: string;
  sqrt_price_x_96: string;
  tick: string;
  pool: { id: string };
  token_0: { id: string; symbol: string; decimals: string };
  token_1: { id: string; symbol: string; decimals: string };
}

interface GraphQLResult<T> {
  data?: T;
  errors?: Array<{ message: string }>;
}

async function query<T>(queryText: string): Promise<T> {
  let response: Response | null = null;
  let directError: unknown = null;
  try {
    response = await fetch(SUBGRAPH_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: queryText }),
      cache: "no-store",
    });
    if (!response.ok) {
      directError = new Error(`Subgraph returned ${response.status} ${response.statusText}`);
      response = null;
    }
  } catch (error) {
    directError = error;
  }

  if (!response) {
    try {
      const snapshotUrl =
        typeof window === "undefined"
          ? null
          : window.location.pathname.startsWith("/SHIDASCAN")
            ? "/SHIDASCAN/data/subgraph.json"
            : "/data/subgraph.json";
      if (snapshotUrl) {
        const snapshotResponse = await fetch(snapshotUrl, { cache: "no-store" });
        if (snapshotResponse.ok) {
          const snapshot = (await snapshotResponse.json()) as {
            pools?: SubgraphPool[];
            tokens?: SubgraphToken[] | MarketToken[];
            swaps?: SubgraphSwap[];
            shidoUsdPrice?: string | null;
            latestBlock?: string | null;
            error?: string;
          };
          if (snapshot.error) throw new Error(snapshot.error);

          if (queryText.includes("_meta")) {
            return {
              _meta: snapshot.latestBlock
                ? { block: { number: Number(snapshot.latestBlock) } }
                : null,
            } as T;
          }
          if (queryText.includes("bundles")) {
            return {
              bundles: snapshot.shidoUsdPrice
                ? [{ eth_price_usd: snapshot.shidoUsdPrice }]
                : [],
            } as T;
          }
          if (queryText.includes("swaps")) {
            const poolMatch = queryText.match(/pool:\s*"([^"]+)"/);
            const originMatch = queryText.match(/origin:\s*"([^"]+)"/);
            let swaps = [...(snapshot.swaps ?? [])];
            if (poolMatch) {
              swaps = swaps.filter((swap) => swap.pool.id.toLowerCase() === poolMatch[1].toLowerCase());
            }
            if (originMatch) {
              swaps = swaps.filter((swap) => swap.origin.toLowerCase() === originMatch[1].toLowerCase());
            }
            const firstMatch = queryText.match(/swaps\(first:\s*(\d+)/);
            if (firstMatch) swaps = swaps.slice(0, Number(firstMatch[1]));
            return { swaps } as T;
          }
          if (queryText.includes("tokens")) {
            const marketTokens = (snapshot.tokens ?? []) as MarketToken[];
            return { tokens: marketTokens } as T;
          }
          if (queryText.includes("pool(id:")) {
            const idMatch = queryText.match(/pool\(id:\s*"([^"]+)"/);
            const pool = idMatch
              ? snapshot.pools?.find((item) => item.id.toLowerCase() === idMatch[1].toLowerCase()) ?? null
              : null;
            return { pool } as T;
          }
          if (queryText.includes("pools")) {
            return { pools: snapshot.pools ?? [] } as T;
          }
        }
      }
    } catch (snapshotError) {
      if (snapshotError instanceof Error) directError = snapshotError;
    }
    throw new Error(
      directError instanceof Error
        ? directError.message
        : "Subgraph network request failed",
    );
  }
  if (!response.ok) {
    throw new Error(`Subgraph returned ${response.status} ${response.statusText}`);
  }
  const result = (await response.json()) as GraphQLResult<T>;
  if (result.errors?.length) {
    throw new Error(result.errors.map((item) => item.message).join("; "));
  }
  if (!result.data) throw new Error("Subgraph response did not contain data");
  return result.data;
}

const POOL_FIELDS = `
  id
  token_0 { id symbol name decimals total_supply volume_usd derived_eth total_value_locked_usd tx_count pool_count }
  token_1 { id symbol name decimals total_supply volume_usd derived_eth total_value_locked_usd tx_count pool_count }
  fee_tier liquidity sqrt_price token_0_price token_1_price volume_usd total_value_locked_usd tx_count
`;

export async function getPools(first = 100): Promise<SubgraphPool[]> {
  const data = await query<{ pools: Array<Omit<SubgraphPool, "pool_day_data">> }>(
    `{ pools(first: ${first}, orderBy: total_value_locked_usd, orderDirection: desc) { ${POOL_FIELDS} } }`,
  );
  return data.pools.map((pool) => ({ ...pool, pool_day_data: [] }));
}

export async function getPool(id: string): Promise<SubgraphPool | null> {
  const safeId = id.toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(safeId)) {
    throw new Error("Enter a valid pool address");
  }
  const data = await query<{ pool: SubgraphPool | null }>(
    `query { pool(id: "${safeId}") { ${POOL_FIELDS} pool_day_data(first: 30, orderBy: date, orderDirection: desc) { date sqrt_price tvl_usd volume_usd token_0_price token_1_price } } }`,
  );
  if (!data.pool) return null;
  return {
    ...data.pool,
    pool_day_data: [...data.pool.pool_day_data].reverse(),
  };
}

export async function getTokens(first = 100): Promise<SubgraphToken[]> {
  const data = await query<{ tokens: SubgraphToken[] }>(
    `{ tokens(first: ${first}, orderBy: total_value_locked_usd, orderDirection: desc) { id symbol name decimals total_supply volume_usd derived_eth total_value_locked_usd tx_count pool_count } }`,
  );
  return data.tokens;
}

export async function getMarketTokensPage(
  first = 200,
  skip = 0,
): Promise<MarketToken[]> {
  if (!Number.isInteger(first) || first < 1 || first > 1000) {
    throw new Error("Market token page size must be between 1 and 1000");
  }
  if (!Number.isInteger(skip) || skip < 0) {
    throw new Error("Market token page offset must be a non-negative integer");
  }
  const data = await query<{ tokens: MarketToken[] }>(
    `{ tokens(first: ${first}, skip: ${skip}, orderBy: id, orderDirection: asc) { id symbol name decimals total_supply volume_usd derived_eth total_value_locked_usd tx_count pool_count token_day_data(first: 7, orderBy: date, orderDirection: desc) { date price_usd } } }`,
  );
  return data.tokens;
}

export async function getAllMarketTokens(): Promise<MarketToken[]> {
  const pageSize = 200;
  const tokens: MarketToken[] = [];
  for (let skip = 0; ; skip += pageSize) {
    const page = await getMarketTokensPage(pageSize, skip);
    tokens.push(...page);
    if (page.length < pageSize) return tokens;
  }
}

export async function getLatestSwaps(
  first = 5,
  origin?: string,
): Promise<SubgraphSwap[]> {
  if (!Number.isInteger(first) || first < 1 || first > 100) {
    throw new Error("Swap result count must be between 1 and 100");
  }
  const safeOrigin = origin?.toLowerCase();
  if (safeOrigin && !/^0x[0-9a-f]{40}$/.test(safeOrigin)) {
    throw new Error("Enter a valid wallet address");
  }
  const where = safeOrigin ? `, where: { origin: "${safeOrigin}" }` : "";
  const data = await query<{ swaps: SubgraphSwap[] }>(
    `{ swaps(first: ${first}, orderBy: timestamp, orderDirection: desc${where}) { id transaction { id } timestamp origin sender recipient amount_0 amount_1 amount_usd sqrt_price_x_96 tick pool { id } token_0 { id symbol decimals } token_1 { id symbol decimals } } }`,
  );
  return data.swaps;
}

export async function getRecentSwaps(
  poolAddress: string,
): Promise<SubgraphSwap[]> {
  const safeId = poolAddress.toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(safeId)) {
    throw new Error("Enter a valid pool address");
  }
  const data = await query<{ swaps: SubgraphSwap[] }>(
    `query { swaps(first: 30, orderBy: timestamp, orderDirection: desc, where: { pool: "${safeId}" }) { id transaction { id } timestamp origin sender recipient amount_0 amount_1 amount_usd sqrt_price_x_96 tick pool { id } token_0 { id symbol decimals } token_1 { id symbol decimals } } }`,
  );
  return data.swaps;
}

export async function getShidoUsdPrice(): Promise<string | null> {
  const data = await query<{ bundles: Array<{ eth_price_usd: string }> }>(
    "{ bundles(first: 1) { eth_price_usd } }",
  );
  return data.bundles[0]?.eth_price_usd ?? null;
}

export async function getLatestBlockNumber(): Promise<string | null> {
  const data = await query<{ _meta: { block: { number: number } } | null }>(
    "{ _meta { block { number } } }",
  );
  return data._meta?.block.number.toString() ?? null;
}
