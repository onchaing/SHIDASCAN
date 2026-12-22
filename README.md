# ShidoScan — Explorer & DEX

A responsive Shido Network explorer and non-custodial V3 DEX interface built with Next.js App Router, TypeScript, Tailwind CSS, wagmi, viem, and RainbowKit. There is no backend database: explorer information comes from ShidoScan's Blockscout API, pool data from the Shido DEX subgraph, and wallet/chain reads from Shido RPC.

## Run locally

Requirements: Node.js 20.9 or later and npm.

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. To create the production build for Cloudflare Pages:

```powershell
npm run build
```

The static site is written to `out/`. Set the Cloudflare Pages build command to
`npm run build` and the build output directory to `out`. Cloudflare Pages serves
the exported `index.html` fallback for paths not emitted at build time; client
detail routes read parameters from the current URL and fetch live data in the
browser. Next.js emits one reserved `__cloudflare_spa__` parameter per dynamic
route to validate and export those route entry points; real IDs are resolved
client-side through the Pages fallback.

The app requests the subgraph directly in the browser first. If the browser
rejects the upstream CORS headers, `npm run build` automatically runs the
`prebuild` exporter and packages a real-data snapshot in `public/data/` for the
static site. The app labels snapshot data with its export time and indexed
block; the snapshot is refreshed on each site build, not continuously. It
contains all token pages returned by the exporter, the top 100 pools, the
latest 1,000 network swaps, 30 days of pool history, and 7 days of token history.
If export fails, the build still completes and the site surfaces the exact
source error instead of serving fabricated data. No third-party data proxy is
used. The generated snapshot is ignored by Git and should not be committed.

To repeat mainnet contract discovery and verification:

```powershell
npm run verify:contracts
```

The verifier prints the discovered addresses and the environment assignments. It checks chain ID, bytecode, ShidoScan source verification/labels, and the router/quoter factory and wrapped-native relationships. If custom addresses are supplied through environment variables, set `NEXT_PUBLIC_CONTRACTS_VERIFIED=true` only after the verifier passes for that configuration. Without valid verified configuration, the swap UI shows `Router not verified for mainnet yet` and disables swap execution.

## Sources and configuration

- **Explorer:** `https://shidoscan.net/api/v2` for blocks, transactions, addresses, balances, tokens, transfers, and search.
- **DEX:** `https://prod-v2-graph-node.shidoscan.com/subgraphs/name/shido/mainnet`. GraphQL was introspected before writing queries. This deployment uses snake_case fields such as `token_0`, `fee_tier`, `total_value_locked_usd`, `amount_0`, and `pool_day_data`. Daily pool data is available; hourly pool data is not.
- **RPC:** HTTP fallback order is `https://evm.shidoscan.net`, `https://9008.rpc.thirdweb.com`, then `https://lb.routeme.sh/rpc/evm/9008`. WebSocket defaults to `wss://wss.shidoscan.net`.
- **Contracts:** verified addresses and the source/on-chain evidence are recorded in [ADDRESSES.md](./ADDRESSES.md); those verified mainnet addresses are also the defaults in `src/lib/contracts.ts`.

`.env.example` documents each supported variable:

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SHIDO_RPC_WS` | Optional WebSocket override; defaults to the ShidoScan WSS endpoint. |
| `NEXT_PUBLIC_V3_FACTORY` | V3 factory address. |
| `NEXT_PUBLIC_SWAP_ROUTER` | SwapRouter02 address. |
| `NEXT_PUBLIC_QUOTER_V2` | QuoterV2 address. |
| `NEXT_PUBLIC_WSHIDO` | Wrapped SHIDO token address. |
| `NEXT_PUBLIC_CONTRACTS_VERIFIED` | Explicit verification acknowledgement for custom address overrides. |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Optional WalletConnect project ID; when empty, injected and Coinbase wallet connectors remain available. |

## Pages

- `/` — live latest blocks and transactions, RPC block height and gas price, and highest-TVL pool shortcuts.
- `/tx/[hash]`, `/block/[number]`, `/address/[address]`, `/token/[address]` — Blockscout-backed detail views.
- `/pools`, `/pools/[address]` — subgraph pool tables, daily price history when available, recent swaps, WebSocket events and a five-second polling fallback.
- `/tokens` — subgraph token data with USD prices derived from the subgraph's WSHIDO/USD bundle; if that USD source is unavailable, the UI shows the token's SHIDO-denominated value instead.
- `/swap` — wallet balances and on-chain QuoterV2 quotes, routes up to three hops, slippage/minimum-received display, approval and swap receipts. SHIDO input uses WSHIDO with native value; SHIDO output unwraps WSHIDO through Router02 multicall.

## Limitations

- The provided sketch PNGs and `design/` folder were absent from the checkout. The UI follows the written dark-theme and layout requirements but cannot claim exact sketch fidelity.
- Pool history is daily because this subgraph does not expose `PoolHourData`.
- Market values and quotes are never synthesized. An unavailable source is surfaced as an error or unavailable value; unavailable USD conversion does not fall back to a made-up peg.
- Router02 was verified as a direct-approval router, not a Permit2 router. The implementation uses its verified ABI in a separate module and does not mix in Permit2 semantics.
- WalletConnect is optional and requires a user-provided project ID. The app does not contain wallet secrets or request private keys.
