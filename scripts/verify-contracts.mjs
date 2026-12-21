const EXPLORER = "https://shidoscan.net/api/v2";
const SUBGRAPH =
  "https://prod-v2-graph-node.shidoscan.com/subgraphs/name/shido/mainnet";
const RPCS = [
  "https://evm.shidoscan.net",
  "https://9008.rpc.thirdweb.com",
  "https://lb.routeme.sh/rpc/evm/9008",
];
const SELECTORS = {
  factory: "0xc45a0155",
  weth9: "0x4aa4a4fc",
};

async function getJson(url) {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`${url} returned ${response.status} ${response.statusText}`);
  }
  return response.json();
}

async function graphql(query) {
  const response = await fetch(SUBGRAPH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!response.ok) {
    throw new Error(`Subgraph returned ${response.status} ${response.statusText}`);
  }
  const result = await response.json();
  if (result.errors?.length) {
    throw new Error(result.errors.map((error) => error.message).join("; "));
  }
  if (!result.data) throw new Error("Subgraph response has no data");
  return result.data;
}

async function rpc(method, params) {
  const errors = [];
  for (const url of RPCS) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const result = await response.json();
      if (result.error) throw new Error(result.error.message ?? "RPC error");
      return result.result;
    } catch (error) {
      errors.push(`${url}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(errors.join(" | "));
}

async function lookupContract(term, expectedName) {
  const result = await getJson(
    `${EXPLORER}/search?q=${encodeURIComponent(term)}`,
  );
  const item = result.items?.find(
    (candidate) =>
      candidate.type === "contract" &&
      candidate.name?.toLowerCase() === expectedName.toLowerCase() &&
      /^0x[0-9a-fA-F]{40}$/.test(candidate.address_hash ?? ""),
  );
  if (!item?.address_hash) {
    throw new Error(`No labelled ${expectedName} contract found on ShidoScan`);
  }
  return item.address_hash;
}

async function addressInfo(address, expectedName) {
  const info = await getJson(
    `${EXPLORER}/addresses/${encodeURIComponent(address)}`,
  );
  if (!info.is_contract) throw new Error(`${address} is not a contract`);
  if (!info.is_verified) throw new Error(`${address} is not source-verified`);
  if (
    expectedName &&
    info.name?.toLowerCase() !== expectedName.toLowerCase()
  ) {
    throw new Error(
      `${address} is labelled ${info.name ?? "unlabelled"}, expected ${expectedName}`,
    );
  }
  return info;
}

async function codeExists(address) {
  const code = await rpc("eth_getCode", [address, "latest"]);
  return typeof code === "string" && code !== "0x" && code.length > 2;
}

async function readAddress(address, selector) {
  const result = await rpc("eth_call", [{ to: address, data: selector }, "latest"]);
  if (typeof result !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(result)) {
    throw new Error(`Unexpected eth_call result from ${address}: ${result}`);
  }
  return `0x${result.slice(-40)}`.toLowerCase();
}

async function main() {
  const chainId = await rpc("eth_chainId", []);
  if (chainId !== "0x2330") {
    throw new Error(`RPC chain ID was ${chainId}; expected 0x2330 (9008)`);
  }

  const [factoryData, poolData] = await Promise.all([
    graphql("{ factories(first: 1) { id pool_count } }"),
    graphql(
      "{ pools(first: 20, orderBy: total_value_locked_usd, orderDirection: desc) { token_0 { id symbol } token_1 { id symbol } } }",
    ),
  ]);
  const factoryFromSubgraph = factoryData.factories?.[0]?.id;
  if (!/^0x[0-9a-fA-F]{40}$/.test(factoryFromSubgraph ?? "")) {
    throw new Error("Subgraph did not provide a valid factory address");
  }
  const wrappedToken = poolData.pools
    ?.flatMap((pool) => [pool.token_0, pool.token_1])
    .find((token) => token.symbol === "WSHIDO");
  if (!wrappedToken?.id) {
    throw new Error("No WSHIDO token was found in the subgraph pool data");
  }

  const factory =
    process.env.NEXT_PUBLIC_V3_FACTORY || factoryFromSubgraph;
  const router =
    process.env.NEXT_PUBLIC_SWAP_ROUTER ||
    (await lookupContract("SwapRouter", "SwapRouter02"));
  const quoter =
    process.env.NEXT_PUBLIC_QUOTER_V2 ||
    (await lookupContract("QuoterV2", "QuoterV2"));
  const wshido = process.env.NEXT_PUBLIC_WSHIDO || wrappedToken.id;

  const [factoryInfo, routerInfo, quoterInfo, wshidoInfo] = await Promise.all([
    addressInfo(factory, "UniswapV3Factory"),
    addressInfo(router, "SwapRouter02"),
    addressInfo(quoter, "QuoterV2"),
    addressInfo(wshido, "WSHIDO"),
  ]);
  const codeChecks = await Promise.all(
    [factory, router, quoter, wshido].map(async (address) => ({
      address,
      hasCode: await codeExists(address),
    })),
  );
  if (codeChecks.some((check) => !check.hasCode)) {
    throw new Error("At least one discovered contract has no deployed bytecode");
  }

  const [routerFactory, routerWshido, quoterFactory] = await Promise.all([
    readAddress(router, SELECTORS.factory),
    readAddress(router, SELECTORS.weth9),
    readAddress(quoter, SELECTORS.factory),
  ]);
  const expectedFactory = factoryFromSubgraph.toLowerCase();
  const expectedWshido = wrappedToken.id.toLowerCase();
  const relationships = {
    routerFactoryMatchesSubgraph: routerFactory === expectedFactory,
    routerWshidoMatchesSubgraph: routerWshido === expectedWshido,
    quoterFactoryMatchesSubgraph: quoterFactory === expectedFactory,
  };
  if (Object.values(relationships).some((matches) => !matches)) {
    throw new Error(`Contract relationship verification failed: ${JSON.stringify(relationships)}`);
  }

  const routerSource = await getJson(
    `${EXPLORER}/smart-contracts/${encodeURIComponent(router)}`,
  );
  const sources = [
    routerSource.source_code ?? "",
    ...(routerSource.additional_sources ?? []).map(
      (source) => source.source_code ?? "",
    ),
  ].join("\n");
  const routerMode = /PERMIT2|permit2|permitTransferFrom/i.test(sources)
    ? "SwapRouter02-Permit2"
    : "SwapRouter02-direct-approval";

  const evidence = {
    chainId,
    contracts: {
      factory: {
        address: factory,
        source: "Shido DEX subgraph factory id",
        explorerName: factoryInfo.name,
        sourceVerified: factoryInfo.is_verified,
      },
      swapRouter: {
        address: router,
        source: "ShidoScan labelled contract search",
        explorerName: routerInfo.name,
        sourceVerified: routerInfo.is_verified,
      },
      quoterV2: {
        address: quoter,
        source: "ShidoScan labelled contract search",
        explorerName: quoterInfo.name,
        sourceVerified: quoterInfo.is_verified,
      },
      wshido: {
        address: wshido,
        source: "WSHIDO token referenced by top-liquidity subgraph pools",
        explorerName: wshidoInfo.name,
        sourceVerified: wshidoInfo.is_verified,
      },
    },
    codeChecks,
    relationships: {
      routerFactory,
      routerWshido,
      quoterFactory,
      ...relationships,
    },
    routerMode,
    allChecksPassed: true,
  };

  console.log(JSON.stringify(evidence, null, 2));
  console.log("\nVerified environment values:");
  console.log(`NEXT_PUBLIC_V3_FACTORY=${factory}`);
  console.log(`NEXT_PUBLIC_SWAP_ROUTER=${router}`);
  console.log(`NEXT_PUBLIC_QUOTER_V2=${quoter}`);
  console.log(`NEXT_PUBLIC_WSHIDO=${wshido}`);
  console.log("NEXT_PUBLIC_CONTRACTS_VERIFIED=true");
}

main().catch((error) => {
  console.error(
    JSON.stringify(
      {
        allChecksPassed: false,
        error: error instanceof Error ? error.message : String(error),
      },
      null,
      2,
    ),
  );
  process.exitCode = 1;
});
