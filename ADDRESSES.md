# Shido mainnet contract evidence

The addresses below were discovered from the ShidoScan mainnet explorer and the live Shido DEX subgraph, then checked against Shido RPC by `npm run verify:contracts`. No testnet addresses were used.

| Contract | Address | Discovery source |
|---|---|---|
| V3 factory | `0xA17f1D96379d53B235587136F86880932c2b605F` | `factories(first: 1) { id pool_count }` in the [Shido DEX subgraph](https://prod-v2-graph-node.shidoscan.com/subgraphs/name/shido/mainnet); ShidoScan labels it `UniswapV3Factory`. |
| Swap router | `0x1c5316BA88a99a5c35389053D987aFfa502bfa8f` | ShidoScan search for `SwapRouter` returns the verified `SwapRouter02` contract. |
| Quoter V2 | `0xFcCBDe0ffbaba6533787d1b930a06d1aca9e9727` | ShidoScan search for `QuoterV2` returns the verified `QuoterV2` contract. |
| WSHIDO | `0x8cbafFD9b658997E7bf87E98FEbF6EA6917166F7` | `WSHIDO` token address referenced by the highest-TVL pool records in the subgraph; ShidoScan verifies and labels the contract `WSHIDO`. |

## Verification results

`npm run verify:contracts` confirmed:

- RPC chain ID is `0x2330` (9008).
- All four addresses return deployed bytecode from `eth_getCode`.
- ShidoScan address metadata marks all four as contracts with verified source and the expected labels.
- `SwapRouter02.factory()` returns `0xa17f1d96379d53b235587136f86880932c2b605f`, matching the subgraph factory.
- `SwapRouter02.WETH9()` returns `0x8cbaffd9b658997e7bf87e98febf6ea6917166f7`, matching the subgraph WSHIDO token.
- `QuoterV2.factory()` returns the same subgraph factory.
- The router's verified ABI exposes `exactInput`, `exactInputSingle`, `multicall(uint256,bytes[])`, `WETH9`, and `factory`. Its verified source tree contains no Permit2 integration; the app therefore keeps a dedicated `swap-router02.ts` module and uses the deployed router's ERC-20 `approve(router, amount)` flow. This is not a Permit2 allowance flow.

Evidence links: [factory](https://shidoscan.net/address/0xA17f1D96379d53B235587136F86880932c2b605F), [SwapRouter02](https://shidoscan.net/address/0x1c5316BA88a99a5c35389053D987aFfa502bfa8f), [QuoterV2](https://shidoscan.net/address/0xFcCBDe0ffbaba6533787d1b930a06d1aca9e9727), [WSHIDO](https://shidoscan.net/address/0x8cbafFD9b658997E7bf87E98FEbF6EA6917166F7), [subgraph endpoint](https://prod-v2-graph-node.shidoscan.com/subgraphs/name/shido/mainnet).

The requested testnet documentation endpoint returned HTTP 521 during inspection. It was not used as evidence and no testnet contract address was copied into the mainnet configuration.
