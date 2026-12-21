export const BLOCKSCOUT_API = "https://shidoscan.net/api/v2";

export interface ExplorerBlock {
  hash: string;
  height: number;
  timestamp: string;
  transactions_count?: number;
  gas_used?: string;
  gas_limit?: string;
  miner?: { hash: string; name?: string | null };
}

export interface ExplorerTransaction {
  hash: string;
  from: { hash: string; name?: string | null };
  to?: { hash: string; name?: string | null } | null;
  value: string;
  fee?: { value: string } | null;
  gas_used?: string | null;
  gas_price?: string | null;
  status?: string | null;
  block?: number | null;
  block_number?: number | null;
  timestamp?: string | null;
  method?: string | null;
  token_transfers?: TokenTransfer[];
  raw_input?: string;
}

export interface ExplorerAddress {
  hash: string;
  name?: string | null;
  is_contract?: boolean;
  is_verified?: boolean;
  coin_balance?: string | null;
  token_balances?: TokenBalance[];
}

export interface ExplorerToken {
  address?: string;
  address_hash?: string;
  name?: string | null;
  symbol?: string | null;
  decimals?: string | null;
  total_supply?: string | null;
  holders_count?: string | null;
  type?: string | null;
  icon_url?: string | null;
}

export interface TokenBalance {
  token: ExplorerToken;
  value: string;
}

export interface TokenTransfer {
  transaction_hash?: string;
  from: { hash: string; name?: string | null };
  to: { hash: string; name?: string | null };
  total: { value: string; decimals?: string; token?: ExplorerToken };
  token?: ExplorerToken;
}

export interface ExplorerPage<T> {
  items: T[];
  next_page_params?: Record<string, string | number> | null;
}

export interface ExplorerSearchItem {
  type: string;
  url?: string;
  address_hash?: string;
  transaction_hash?: string;
  block_number?: number;
  name?: string | null;
  symbol?: string | null;
}

export class ExplorerApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "ExplorerApiError";
  }
}

async function request<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BLOCKSCOUT_API}${path}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
  } catch (error) {
    throw new ExplorerApiError(
      error instanceof Error ? error.message : "Network request failed",
    );
  }
  if (!response.ok) {
    throw new ExplorerApiError(
      `Blockscout returned ${response.status} ${response.statusText}`,
      response.status,
    );
  }
  return (await response.json()) as T;
}

export function getBlocks(): Promise<ExplorerPage<ExplorerBlock>> {
  return request("/blocks");
}

export function getTransactions(): Promise<ExplorerPage<ExplorerTransaction>> {
  return request("/transactions");
}

export function getTransaction(hash: string): Promise<ExplorerTransaction> {
  return request(`/transactions/${encodeURIComponent(hash)}`);
}

export function getBlock(number: string): Promise<ExplorerBlock> {
  return request(`/blocks/${encodeURIComponent(number)}`);
}

export function getBlockTransactions(
  number: string,
): Promise<ExplorerPage<ExplorerTransaction>> {
  return request(`/blocks/${encodeURIComponent(number)}/transactions`);
}

export function getAddress(address: string): Promise<ExplorerAddress> {
  return request(`/addresses/${encodeURIComponent(address)}`);
}

export function getAddressTransactions(
  address: string,
): Promise<ExplorerPage<ExplorerTransaction>> {
  return request(`/addresses/${encodeURIComponent(address)}/transactions`);
}

export function getAddressTokenBalances(
  address: string,
): Promise<TokenBalance[]> {
  return request(`/addresses/${encodeURIComponent(address)}/token-balances`);
}

export function getToken(address: string): Promise<ExplorerToken> {
  return request(`/tokens/${encodeURIComponent(address)}`);
}

export function getTokenTransfers(
  address: string,
): Promise<ExplorerPage<TokenTransfer>> {
  return request(`/tokens/${encodeURIComponent(address)}/transfers`);
}

export function searchExplorer(
  query: string,
): Promise<ExplorerPage<ExplorerSearchItem>> {
  return request(`/search?q=${encodeURIComponent(query)}`);
}
