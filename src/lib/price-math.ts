const Q192 = 2n ** 192n;
const MAX_DECIMAL_PLACES = 30;

function parseDecimal(value: string): { digits: bigint; scale: number } {
  const trimmed = value.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error(`Invalid decimal value: ${value}`);
  }
  const negative = trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [whole = "0", fraction = ""] = unsigned.split(".");
  const digits = BigInt(`${whole}${fraction}`);
  return {
    digits: negative ? -digits : digits,
    scale: fraction.length,
  };
}

function renderDecimal(digits: bigint, scale: number): string {
  const negative = digits < 0n;
  const absolute = negative ? -digits : digits;
  const raw = absolute.toString().padStart(scale + 1, "0");
  if (scale === 0) return `${negative ? "-" : ""}${raw}`;
  const whole = raw.slice(0, -scale);
  const fraction = raw.slice(-scale).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

export function multiplyDecimals(left: string, right: string): string {
  const a = parseDecimal(left);
  const b = parseDecimal(right);
  return renderDecimal(a.digits * b.digits, a.scale + b.scale);
}

export function divideDecimals(
  numerator: string,
  denominator: string,
  precision = 18,
): string | null {
  const a = parseDecimal(numerator);
  const b = parseDecimal(denominator);
  if (b.digits === 0n) return null;
  const scaledNumerator =
    a.digits * 10n ** BigInt(precision + b.scale);
  const scaledDenominator = b.digits * 10n ** BigInt(a.scale);
  return renderDecimal(scaledNumerator / scaledDenominator, precision);
}

export function compareDecimals(left: string, right: string): number {
  const a = parseDecimal(left);
  const b = parseDecimal(right);
  const scale = Math.max(a.scale, b.scale);
  const leftScaled = a.digits * 10n ** BigInt(scale - a.scale);
  const rightScaled = b.digits * 10n ** BigInt(scale - b.scale);
  return leftScaled === rightScaled ? 0 : leftScaled < rightScaled ? -1 : 1;
}

export function percentageChange(current: string, previous: string): string | null {
  const a = parseDecimal(current);
  const b = parseDecimal(previous);
  if (b.digits <= 0n) return null;
  const scale = Math.max(a.scale, b.scale);
  const currentScaled = a.digits * 10n ** BigInt(scale - a.scale);
  const previousScaled = b.digits * 10n ** BigInt(scale - b.scale);
  return renderDecimal(((currentScaled - previousScaled) * 10_000n) / previousScaled, 2);
}

export function formatDecimal(
  value: string | null | undefined,
  maximumFractionDigits = 6,
): string {
  if (value === null || value === undefined || value === "") return "—";
  try {
    const parsed = parseDecimal(value);
    const scale = Math.min(parsed.scale, maximumFractionDigits);
    const divisor = 10n ** BigInt(parsed.scale - scale);
    return renderDecimal(parsed.digits / divisor, scale);
  } catch {
    return "—";
  }
}

export function priceFromSqrtPriceX96(
  sqrtPriceX96: bigint,
  decimals0: number,
  decimals1: number,
): string {
  if (
    !Number.isInteger(decimals0) ||
    !Number.isInteger(decimals1) ||
    decimals0 < 0 ||
    decimals1 < 0 ||
    decimals0 > 255 ||
    decimals1 > 255
  ) {
    throw new Error("Token decimals are outside the supported range");
  }
  const precision = 18;
  const numerator =
    sqrtPriceX96 *
    sqrtPriceX96 *
    10n ** BigInt(decimals0 + precision);
  const denominator = Q192 * 10n ** BigInt(decimals1);
  return renderDecimal(numerator / denominator, precision);
}

export function getPriceImpactPercent(
  spotOutput: bigint,
  quotedOutput: bigint,
): string | null {
  if (spotOutput <= 0n || quotedOutput < 0n) return null;
  const impactBps = ((spotOutput - quotedOutput) * 10_000n) / spotOutput;
  return renderDecimal(impactBps, 2);
}

export function truncateDecimal(value: string, digits = 6): string {
  const parsed = parseDecimal(value);
  if (parsed.scale <= digits) return value;
  return renderDecimal(
    parsed.digits / 10n ** BigInt(parsed.scale - digits),
    digits,
  );
}

export function isSupportedDecimal(value: string): boolean {
  try {
    const parsed = parseDecimal(value);
    return parsed.scale <= MAX_DECIMAL_PLACES && parsed.digits >= 0n;
  } catch {
    return false;
  }
}
