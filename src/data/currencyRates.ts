export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  /** Reference units per 1 USD for offline calculation */
  ratePerUsd: number;
  /** Suggested default dining tip percentage for destination */
  recommendedTipPercent: number;
  /** Concise local dining etiquette guidance */
  tipCustomSummary: string;
  /** Clean local cash/bill round-up step */
  cashRoundStep: number;
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2, ratePerUsd: 1, recommendedTipPercent: 18, tipCustomSummary: 'United States · 15–20% standard dining tip', cashRoundStep: 1 },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2, ratePerUsd: 0.92, recommendedTipPercent: 10, tipCustomSummary: 'Eurozone · Service often included · 5–10% or round up', cashRoundStep: 1 },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2, ratePerUsd: 0.79, recommendedTipPercent: 12.5, tipCustomSummary: 'United Kingdom · 10–12.5% if service charge not added', cashRoundStep: 1 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0, ratePerUsd: 152.4, recommendedTipPercent: 0, tipCustomSummary: 'Japan · Tipping is not customary (0%)', cashRoundStep: 100 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', decimals: 2, ratePerUsd: 7.24, recommendedTipPercent: 0, tipCustomSummary: 'China · Tipping is generally not expected (0%)', cashRoundStep: 5 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', decimals: 0, ratePerUsd: 1385, recommendedTipPercent: 0, tipCustomSummary: 'South Korea · Tipping is not customary (0%)', cashRoundStep: 1000 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', decimals: 2, ratePerUsd: 34.6, recommendedTipPercent: 10, tipCustomSummary: 'Thailand · Round up loose change or 10% at sit-down dining', cashRoundStep: 20 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', decimals: 2, ratePerUsd: 1.39, recommendedTipPercent: 15, tipCustomSummary: 'Canada · 15–20% standard dining tip', cashRoundStep: 1 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2, ratePerUsd: 1.52, recommendedTipPercent: 10, tipCustomSummary: 'Australia · Optional; 10% for standout table service', cashRoundStep: 1 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', decimals: 2, ratePerUsd: 0.88, recommendedTipPercent: 5, tipCustomSummary: 'Switzerland · Service included · round up ~5%', cashRoundStep: 1 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', decimals: 2, ratePerUsd: 20.1, recommendedTipPercent: 15, tipCustomSummary: 'Mexico · 10–15% customary table tip (propina)', cashRoundStep: 10 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', decimals: 2, ratePerUsd: 5.75, recommendedTipPercent: 10, tipCustomSummary: 'Brazil · 10% service charge is usually added', cashRoundStep: 5 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 2, ratePerUsd: 84.4, recommendedTipPercent: 10, tipCustomSummary: 'India · 5–10% if service charge is not included', cashRoundStep: 20 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', decimals: 2, ratePerUsd: 3.67, recommendedTipPercent: 10, tipCustomSummary: 'UAE · 10% customary if not already included', cashRoundStep: 5 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2, ratePerUsd: 1.34, recommendedTipPercent: 0, tipCustomSummary: 'Singapore · 10% service charge usually already on bill', cashRoundStep: 1 },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', decimals: 2, ratePerUsd: 7.78, recommendedTipPercent: 0, tipCustomSummary: 'Hong Kong · 10% service charge usually already on bill', cashRoundStep: 10 },
  { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$', decimals: 0, ratePerUsd: 32.3, recommendedTipPercent: 0, tipCustomSummary: 'Taiwan · Service charge included or tipping not expected', cashRoundStep: 10 },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', decimals: 0, ratePerUsd: 25350, recommendedTipPercent: 5, tipCustomSummary: 'Vietnam · Optional; round up or 5–10% at upscale spots', cashRoundStep: 5000 },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', decimals: 0, ratePerUsd: 15850, recommendedTipPercent: 5, tipCustomSummary: 'Indonesia · Optional; 5–10% if service not included', cashRoundStep: 5000 },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺', decimals: 2, ratePerUsd: 34.5, recommendedTipPercent: 10, tipCustomSummary: 'Turkey · 10% customary in sit-down restaurants', cashRoundStep: 10 },
  { code: 'PLN', name: 'Polish Zloty', symbol: 'zł', decimals: 2, ratePerUsd: 4.02, recommendedTipPercent: 10, tipCustomSummary: 'Poland · 10% customary for good table service', cashRoundStep: 5 },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr', decimals: 2, ratePerUsd: 10.75, recommendedTipPercent: 5, tipCustomSummary: 'Sweden · Service included · round up 5–10% if happy', cashRoundStep: 10 },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr', decimals: 2, ratePerUsd: 11.05, recommendedTipPercent: 5, tipCustomSummary: 'Norway · Service included · round up 5–10%', cashRoundStep: 10 },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr', decimals: 2, ratePerUsd: 6.87, recommendedTipPercent: 0, tipCustomSummary: 'Denmark · Service included in bill by law', cashRoundStep: 10 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', decimals: 2, ratePerUsd: 18.05, recommendedTipPercent: 10, tipCustomSummary: 'South Africa · 10–15% standard dining tip', cashRoundStep: 10 },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', decimals: 2, ratePerUsd: 49.3, recommendedTipPercent: 10, tipCustomSummary: 'Egypt · 10% table tip (plus small cash baksheesh)', cashRoundStep: 10 },
];

export function getCurrencyByCode(code: string): CurrencyInfo {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}

const LANG_TO_CURRENCY: Record<string, string> = {
  en: 'USD',
  ja: 'JPY',
  fr: 'EUR',
  de: 'EUR',
  it: 'EUR',
  es: 'EUR',
  nl: 'EUR',
  pt: 'EUR',
  el: 'EUR',
  fi: 'EUR',
  zh: 'CNY',
  'zh-TW': 'TWD',
  ko: 'KRW',
  th: 'THB',
  vi: 'VND',
  id: 'IDR',
  hi: 'INR',
  ar: 'AED',
  tr: 'TRY',
  pl: 'PLN',
  sv: 'SEK',
  no: 'NOK',
  da: 'DKK',
};

export function suggestCurrencyForLanguage(langCode: string): string {
  return LANG_TO_CURRENCY[langCode] ?? 'EUR';
}
