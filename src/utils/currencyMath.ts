import { getCurrencyByCode } from '../data/currencyRates';

/**
 * Safely evaluates a basic arithmetic expression (+, -, *, /) for summing
 * multiple menu items or shopping prices offline without using eval().
 */
export function evaluateAmountExpression(expr: string): number {
  const cleaned = expr.replace(/[^0-9.+\-*/]/g, '');
  if (!cleaned) return 0;

  // Tokenize numbers and operators
  const tokens: Array<number | string> = [];
  let currentNum = '';

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      currentNum += ch;
    } else if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      if (currentNum) {
        const parsed = parseFloat(currentNum);
        tokens.push(Number.isFinite(parsed) ? parsed : 0);
        currentNum = '';
      } else if (ch === '-' && tokens.length === 0) {
        currentNum = '-';
        continue;
      }
      if (tokens.length > 0 && typeof tokens[tokens.length - 1] === 'number') {
        tokens.push(ch);
      }
    }
  }

  if (currentNum && currentNum !== '-') {
    const parsed = parseFloat(currentNum);
    tokens.push(Number.isFinite(parsed) ? parsed : 0);
  }

  if (tokens.length === 0) return 0;
  if (typeof tokens[tokens.length - 1] === 'string') {
    tokens.pop();
  }

  // First pass: * and /
  const highPrec: Array<number | string> = [tokens[0]];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const rhs = Number(tokens[i + 1] ?? 0);
    if (op === '*') {
      const lhs = Number(highPrec.pop() ?? 0);
      highPrec.push(lhs * rhs);
    } else if (op === '/') {
      const lhs = Number(highPrec.pop() ?? 0);
      highPrec.push(rhs === 0 ? 0 : lhs / rhs);
    } else {
      highPrec.push(op, rhs);
    }
  }

  // Second pass: + and -
  let total = Number(highPrec[0] ?? 0);
  for (let i = 1; i < highPrec.length; i += 2) {
    const op = highPrec[i];
    const rhs = Number(highPrec[i + 1] ?? 0);
    if (op === '+') total += rhs;
    if (op === '-') total -= rhs;
  }

  return Number.isFinite(total) ? Math.max(0, total) : 0;
}

export function getExchangeRate(
  fromCode: string,
  toCode: string,
  customPairRates?: Record<string, number>
): number {
  if (fromCode === toCode) return 1;
  const pairKey = `${fromCode}->${toCode}`;
  if (customPairRates && customPairRates[pairKey] && customPairRates[pairKey] > 0) {
    return customPairRates[pairKey];
  }
  const reverseKey = `${toCode}->${fromCode}`;
  if (customPairRates && customPairRates[reverseKey] && customPairRates[reverseKey] > 0) {
    return 1 / customPairRates[reverseKey];
  }
  const from = getCurrencyByCode(fromCode);
  const to = getCurrencyByCode(toCode);
  return to.ratePerUsd / from.ratePerUsd;
}

export interface DiningBreakdown {
  baseSourceAmount: number;
  convertedBase: number;
  effectiveTipPercent: number;
  tipSource: number;
  tipConverted: number;
  roundUpDeltaSource: number;
  totalSource: number;
  totalConverted: number;
  perPersonSource: number;
  perPersonConverted: number;
  effectiveRate: number;
  cashRoundStep: number;
}

export function getSmartTipGuidance(fromCode: string): {
  recommendedTipPercent: number;
  summary: string;
  cashRoundStep: number;
} {
  const info = getCurrencyByCode(fromCode);
  return {
    recommendedTipPercent: info.recommendedTipPercent,
    summary: info.tipCustomSummary,
    cashRoundStep: info.cashRoundStep,
  };
}

export function calculateSmartRoundUp(amount: number, cashRoundStep: number): number {
  if (amount <= 0 || cashRoundStep <= 0) return amount;
  return Math.ceil(amount / cashRoundStep) * cashRoundStep;
}

export function calculateDiningBreakdown(params: {
  amount: number;
  fromCode: string;
  toCode: string;
  tipPercent: number;
  splitCount: number;
  serviceIncluded?: boolean;
  roundUpTotal?: boolean;
  customPairRates?: Record<string, number>;
}): DiningBreakdown {
  const info = getCurrencyByCode(params.fromCode);
  const safeAmount = Math.max(0, params.amount);
  const effectiveTipPercent = params.serviceIncluded ? 0 : Math.max(0, params.tipPercent);
  const safeSplit = Math.max(1, Math.min(20, Math.floor(params.splitCount)));
  const effectiveRate = getExchangeRate(
    params.fromCode,
    params.toCode,
    params.customPairRates
  );

  const tipSource = safeAmount * (effectiveTipPercent / 100);
  const unroundedTotalSource = safeAmount + tipSource;
  const totalSource = params.roundUpTotal
    ? calculateSmartRoundUp(unroundedTotalSource, info.cashRoundStep)
    : unroundedTotalSource;
  const roundUpDeltaSource = Math.max(0, totalSource - unroundedTotalSource);

  const convertedBase = safeAmount * effectiveRate;
  const tipConverted = tipSource * effectiveRate;
  const totalConverted = totalSource * effectiveRate;

  return {
    baseSourceAmount: safeAmount,
    convertedBase,
    effectiveTipPercent,
    tipSource,
    tipConverted,
    roundUpDeltaSource,
    totalSource,
    totalConverted,
    perPersonSource: totalSource / safeSplit,
    perPersonConverted: totalConverted / safeSplit,
    effectiveRate,
    cashRoundStep: info.cashRoundStep,
  };
}

export function formatCurrencyAmount(value: number, code: string): string {
  const info = getCurrencyByCode(code);
  const safe = Number.isFinite(value) ? value : 0;
  return `${info.symbol}${safe.toLocaleString('en-US', {
    minimumFractionDigits: info.decimals,
    maximumFractionDigits: info.decimals,
  })}`;
}

export function getCheatSheetSteps(fromCode: string): number[] {
  const info = getCurrencyByCode(fromCode);
  if (info.ratePerUsd >= 500) {
    return [1000, 2000, 5000, 10000, 20000, 50000];
  }
  if (info.ratePerUsd >= 50) {
    return [100, 500, 1000, 2500, 5000, 10000];
  }
  if (info.ratePerUsd >= 10) {
    return [50, 100, 200, 500, 1000, 2000];
  }
  return [1, 5, 10, 20, 50, 100];
}
