import { isAddress, type Address } from "viem";

const VERIFIED_MAINNET_DEFAULTS = {
  factory: "0xA17f1D96379d53B235587136F86880932c2b605F",
  swapRouter: "0x1c5316BA88a99a5c35389053D987aFfa502bfa8f",
  quoterV2: "0xFcCBDe0ffbaba6533787d1b930a06d1aca9e9727",
  wshido: "0x8cbafFD9b658997E7bf87E98FEbF6EA6917166F7",
} as const satisfies Record<string, Address>;

function configuredAddress(value: string | undefined): Address | undefined {
  return value && isAddress(value) ? value : undefined;
}

const environmentAddresses = {
  factory: process.env.NEXT_PUBLIC_V3_FACTORY,
  swapRouter: process.env.NEXT_PUBLIC_SWAP_ROUTER,
  quoterV2: process.env.NEXT_PUBLIC_QUOTER_V2,
  wshido: process.env.NEXT_PUBLIC_WSHIDO,
};

const usingVerifiedDefaults = Object.values(environmentAddresses).every(
  (value) => !value,
);

export const CONTRACTS = {
  factory:
    configuredAddress(environmentAddresses.factory) ??
    (usingVerifiedDefaults ? VERIFIED_MAINNET_DEFAULTS.factory : undefined),
  swapRouter:
    configuredAddress(environmentAddresses.swapRouter) ??
    (usingVerifiedDefaults ? VERIFIED_MAINNET_DEFAULTS.swapRouter : undefined),
  quoterV2:
    configuredAddress(environmentAddresses.quoterV2) ??
    (usingVerifiedDefaults ? VERIFIED_MAINNET_DEFAULTS.quoterV2 : undefined),
  wshido:
    configuredAddress(environmentAddresses.wshido) ??
    (usingVerifiedDefaults ? VERIFIED_MAINNET_DEFAULTS.wshido : undefined),
} as const;

export const CONTRACTS_VERIFIED =
  (usingVerifiedDefaults ||
    process.env.NEXT_PUBLIC_CONTRACTS_VERIFIED === "true") &&
  Boolean(
    CONTRACTS.factory &&
      CONTRACTS.swapRouter &&
      CONTRACTS.quoterV2 &&
      CONTRACTS.wshido,
  );

export const SWAP_DISABLED_MESSAGE = "Router not verified for mainnet yet";
