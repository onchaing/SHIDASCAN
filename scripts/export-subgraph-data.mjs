import { mkdir, writeFile } from "node:fs/promises";

const SUBGRAPH_URL =
  "https://prod-v2-graph-node.shidoscan.com/subgraphs/name/shido/mainnet";

async function graphql(query) {
  const response = await fetch(SUBGRAPH_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!response.ok) throw new Error(`Subgraph returned ${response.status}`);
  const result = await response.json();
  if (result.errors?.length) {
    throw new Error(result.errors.map((error) => error.message).join("; "));
  }
  return result.data ?? {};
}

const poolFields = `
  id
  token_0 { id symbol name decimals total_supply volume_usd derived_eth total_value_locked_usd tx_count pool_count }
  token_1 { id symbol name decimals total_supply volume_usd derived_eth total_value_locked_usd tx_count pool_count }
  fee_tier liquidity sqrt_price token_0_price token_1_price volume_usd total_value_locked_usd tx_count
`;

async function getAllTokens() {
  const pageSize = 1000;
  const tokens = [];
  for (let skip = 0; ; skip += pageSize) {
    const result = await graphql(`{ tokens(first: ${pageSize}, skip: ${skip}, orderBy: id, orderDirection: asc) { id symbol name decimals total_supply volume_usd derived_eth total_value_locked_usd tx_count pool_count token_day_data(first: 7, orderBy: date, orderDirection: desc) { date price_usd } } }`);
    const page = result.tokens ?? [];
    tokens.push(...page);
    if (page.length < pageSize) return tokens;
  }
}

try {
  const [poolResult, tokenResult, swapResult, bundleResult, metaResult] =
    await Promise.all([
      graphql(`{ pools(first: 100, orderBy: total_value_locked_usd, orderDirection: desc) { ${poolFields} pool_day_data(first: 30, orderBy: date, orderDirection: desc) { date sqrt_price tvl_usd volume_usd token_0_price token_1_price } } }`),
      getAllTokens().then((tokens) => ({ tokens })),
      graphql(`{ swaps(first: 1000, orderBy: timestamp, orderDirection: desc) { id transaction { id } timestamp origin sender recipient amount_0 amount_1 amount_usd sqrt_price_x_96 tick pool { id } token_0 { id symbol decimals } token_1 { id symbol decimals } } }`),
      graphql(`{ bundles(first: 1) { eth_price_usd } }`),
      graphql(`{ _meta { block { number } } }`),
    ]);

  const limits = {
    pools: 100,
    networkSwaps: 1000,
    poolHistoryDays: 30,
    tokenHistoryDays: 7,
  };
  await mkdir("public/data", { recursive: true });
  await writeFile(
    "public/data/subgraph.json",
    `${JSON.stringify({
      exportedAt: new Date().toISOString(),
      pools: poolResult.pools ?? [],
      tokens: tokenResult.tokens ?? [],
      swaps: swapResult.swaps ?? [],
      shidoUsdPrice: bundleResult.bundles?.[0]?.eth_price_usd ?? null,
      latestBlock: metaResult._meta?.block?.number?.toString() ?? null,
      limits,
    }, null, 2)}\n`,
  );
  console.log(
    `Exported subgraph snapshot: ${poolResult.pools?.length ?? 0} pools, ${tokenResult.tokens?.length ?? 0} tokens, ${swapResult.swaps?.length ?? 0} swaps`,
  );
} catch (error) {
  await mkdir("public/data", { recursive: true });
  await writeFile(
    "public/data/subgraph.json",
    `${JSON.stringify({
      exportedAt: new Date().toISOString(),
      pools: [],
      tokens: [],
      swaps: [],
      shidoUsdPrice: null,
      latestBlock: null,
      limits: {
        pools: 100,
        networkSwaps: 1000,
        poolHistoryDays: 30,
        tokenHistoryDays: 7,
      },
      error: error instanceof Error ? error.message : String(error),
    }, null, 2)}\n`,
  );
  console.warn("Subgraph snapshot unavailable; app will show source errors.");
}
