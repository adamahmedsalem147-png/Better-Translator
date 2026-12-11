import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  Check,
  Delete,
  Minus,
  Plus,
  RotateCcw,
  Utensils,
  X,
} from 'lucide-react';
import { CURRENCIES, getCurrencyByCode } from '../data/currencyRates';
import {
  calculateDiningBreakdown,
  evaluateAmountExpression,
  formatCurrencyAmount,
  getCheatSheetSteps,
  getExchangeRate,
  getSmartTipGuidance,
} from '../utils/currencyMath';

interface CurrencyCalculatorModalProps {
  open: boolean;
  onClose: () => void;
  defaultForeignCurrency: string;
  homeCurrency: string;
  onChangeHomeCurrency: (code: string) => void;
  onChangeForeignCurrency: (code: string) => void;
  customRates: Record<string, number>;
  onUpdateCustomRate: (fromCode: string, toCode: string, rate: number | null) => void;
}

type ModalSectionFilter = 'all' | 'translate' | 'dining' | 'calculator';

const TIP_PRESETS = [0, 5, 10, 12.5, 15, 18, 20];
const SPLIT_QUICK_OPTIONS = [1, 2, 3, 4, 6];

export const CurrencyCalculatorModal: React.FC<CurrencyCalculatorModalProps> = ({
  open,
  onClose,
  defaultForeignCurrency,
  homeCurrency,
  onChangeHomeCurrency,
  onChangeForeignCurrency,
  customRates,
  onUpdateCustomRate,
}) => {
  const [activeSection, setActiveSection] = useState<ModalSectionFilter>('all');
  const [fromCode, setFromCode] = useState(defaultForeignCurrency || 'JPY');
  const [toCode, setToCode] = useState(homeCurrency || 'USD');

  // Section 01: Currency translate amount
  const [amountInput, setAmountInput] = useState('1250');
  const [editingRate, setEditingRate] = useState(false);
  const [rateDraft, setRateDraft] = useState('');

  // Section 02: Smart dining tip & split bill state
  const smartGuide = useMemo(() => getSmartTipGuidance(fromCode), [fromCode]);
  const [tipPercent, setTipPercent] = useState<number>(() =>
    getSmartTipGuidance(defaultForeignCurrency || 'JPY').recommendedTipPercent
  );
  const [serviceIncluded, setServiceIncluded] = useState(false);
  const [roundUpTotal, setRoundUpTotal] = useState(false);
  const [splitCount, setSplitCount] = useState(2);

  // Section 03: Arithmetic calculator state
  const [calcExpression, setCalcExpression] = useState('1250+600');
  const [sentFeedback, setSentFeedback] = useState(false);

  useEffect(() => {
    if (defaultForeignCurrency) {
      setFromCode(defaultForeignCurrency);
      const nextGuide = getSmartTipGuidance(defaultForeignCurrency);
      setTipPercent(nextGuide.recommendedTipPercent);
      setServiceIncluded(false);
    }
  }, [defaultForeignCurrency]);

  useEffect(() => {
    if (homeCurrency) {
      setToCode(homeCurrency);
    }
  }, [homeCurrency]);

  const numericAmount = useMemo(
    () => evaluateAmountExpression(amountInput),
    [amountInput]
  );

  const calcResult = useMemo(
    () => evaluateAmountExpression(calcExpression),
    [calcExpression]
  );

  const effectiveRate = useMemo(
    () => getExchangeRate(fromCode, toCode, customRates),
    [fromCode, toCode, customRates]
  );

  const breakdown = useMemo(
    () =>
      calculateDiningBreakdown({
        amount: numericAmount,
        fromCode,
        toCode,
        tipPercent,
        splitCount,
        serviceIncluded,
        roundUpTotal,
        customPairRates: customRates,
      }),
    [numericAmount, fromCode, toCode, tipPercent, splitCount, serviceIncluded, roundUpTotal, customRates]
  );

  const cheatSteps = useMemo(() => getCheatSheetSteps(fromCode), [fromCode]);
  const hasCustomOverride = Boolean(
    customRates[`${fromCode}->${toCode}`] || customRates[`${toCode}->${fromCode}`]
  );

  if (!open) return null;

  const fromCurrency = getCurrencyByCode(fromCode);
  const toCurrency = getCurrencyByCode(toCode);

  const handleCurrencyChangeFrom = (nextCode: string) => {
    setFromCode(nextCode);
    onChangeForeignCurrency(nextCode);
    const guide = getSmartTipGuidance(nextCode);
    setTipPercent(guide.recommendedTipPercent);
    setServiceIncluded(false);
    setEditingRate(false);
  };

  const handleSwap = () => {
    const nextFrom = toCode;
    const nextTo = fromCode;
    setFromCode(nextFrom);
    setToCode(nextTo);
    onChangeForeignCurrency(nextFrom);
    onChangeHomeCurrency(nextTo);
    const guide = getSmartTipGuidance(nextFrom);
    setTipPercent(guide.recommendedTipPercent);
    setServiceIncluded(false);
    setEditingRate(false);
  };

  const openRateEditor = () => {
    setRateDraft(effectiveRate.toFixed(effectiveRate < 1 ? 4 : 2));
    setEditingRate(true);
  };

  const saveCustomRate = () => {
    const parsed = parseFloat(rateDraft);
    if (Number.isFinite(parsed) && parsed > 0) {
      onUpdateCustomRate(fromCode, toCode, parsed);
    }
    setEditingRate(false);
  };

  const handleCalcKey = (key: string) => {
    if (key === 'C') {
      setCalcExpression('0');
      return;
    }
    if (key === 'BACK') {
      setCalcExpression((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      return;
    }
    if (key === '=') {
      const rounded = Number(calcResult.toFixed(fromCurrency.decimals));
      setCalcExpression(String(rounded));
      return;
    }
    setCalcExpression((prev) => {
      if (prev === '0' && key >= '0' && key <= '9') {
        return key;
      }
      return `${prev}${key}`;
    });
  };

  const applyCalcToConverter = () => {
    const formattedNum = Number(calcResult.toFixed(fromCurrency.decimals));
    setAmountInput(String(formattedNum));
    setSentFeedback(true);
    setTimeout(() => setSentFeedback(false), 1400);
  };

  const showTranslate = activeSection === 'all' || activeSection === 'translate';
  const showDining = activeSection === 'all' || activeSection === 'dining';
  const showCalculator = activeSection === 'all' || activeSection === 'calculator';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="currency-calc-title"
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Modal Header + Section Switcher */}
        <div className="px-5 sm:px-6 pt-4 pb-3 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Calculator className="w-5 h-5 text-blue-600 shrink-0" />
              <div>
                <h2 id="currency-calc-title" className="text-lg font-bold text-slate-900">
                  Travel Currency, Dining & Calculator
                </h2>
                <p className="text-xs text-slate-500">
                  Offline currency translation, smart international tipping & bill splitting, and price math.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close currency calculator"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Currency tools sections"
            className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl"
          >
            {(
              [
                { id: 'all', label: 'All Sections' },
                { id: 'translate', label: 'Currency' },
                { id: 'dining', label: 'Tip & Split' },
                { id: 'calculator', label: 'Calculator' },
              ] as const
            ).map((tab) => {
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSection(tab.id)}
                  className={`min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* SECTION 01: CURRENCY TRANSLATE */}
          {showTranslate && (
            <section aria-labelledby="section-currency-translate" className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 id="section-currency-translate" className="text-base font-bold text-slate-900">
                    01. Currency Translate
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Convert menu prices, receipts, and street-market quotes offline.
                  </p>
                </div>
                <span className="font-mono-tabular text-xs text-slate-500">
                  1 {fromCode} = {effectiveRate < 0.05 ? effectiveRate.toFixed(5) : effectiveRate.toFixed(4)} {toCode}
                </span>
              </div>

              {/* Currency Pair Selector */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2.5">
                <div>
                  <label htmlFor="calc-from-currency" className="block text-xs font-medium text-slate-600 mb-1">
                    Foreign Price
                  </label>
                  <select
                    id="calc-from-currency"
                    value={fromCode}
                    onChange={(e) => handleCurrencyChangeFrom(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} · {c.name} ({c.symbol})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleSwap}
                  aria-label="Swap currencies"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>

                <div>
                  <label htmlFor="calc-to-currency" className="block text-xs font-medium text-slate-600 mb-1">
                    Your Currency
                  </label>
                  <select
                    id="calc-to-currency"
                    value={toCode}
                    onChange={(e) => {
                      setToCode(e.target.value);
                      onChangeHomeCurrency(e.target.value);
                      setEditingRate(false);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} · {c.name} ({c.symbol})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Primary Conversion Strip */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex-1">
                    <label htmlFor="calc-amount-input" className="block text-xs font-medium text-slate-500 mb-1">
                      Amount in {fromCurrency.code}
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-lg font-semibold text-slate-500">
                        {fromCurrency.symbol}
                      </span>
                      <input
                        id="calc-amount-input"
                        type="text"
                        inputMode="decimal"
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        placeholder="0"
                        className="w-full min-h-[44px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-mono-tabular text-xl font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div className="sm:text-right">
                    <div className="text-xs font-medium text-slate-500">
                      Converted Amount ({toCurrency.code})
                    </div>
                    <div
                      data-testid="converted-base"
                      className="font-display font-mono-tabular text-3xl font-bold text-blue-600 mt-0.5"
                    >
                      {formatCurrencyAmount(breakdown.convertedBase, toCode)}
                    </div>
                  </div>
                </div>

                {/* Rate Source & Custom Rate Controls */}
                <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    {hasCustomOverride ? 'Custom saved exchange rate' : 'Offline reference rate'}
                  </span>

                  {!editingRate ? (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={openRateEditor}
                        className="text-blue-600 font-medium hover:underline"
                      >
                        Set Custom Rate
                      </button>
                      {hasCustomOverride && (
                        <button
                          type="button"
                          onClick={() => onUpdateCustomRate(fromCode, toCode, null)}
                          className="text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Reset
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        step="any"
                        value={rateDraft}
                        onChange={(e) => setRateDraft(e.target.value)}
                        aria-label="Custom exchange rate"
                        className="w-24 px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono-tabular text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={saveCustomRate}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-medium"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRate(false)}
                        className="px-2 py-1 rounded-lg text-slate-500 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Quick Menu & Market Reference */}
              <div>
                <div className="text-xs font-medium text-slate-500 mb-2">
                  Quick Menu & Market Reference ({fromCode} → {toCode})
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {cheatSteps.map((step) => {
                    const converted = step * effectiveRate;
                    return (
                      <button
                        key={step}
                        type="button"
                        onClick={() => setAmountInput(String(step))}
                        className="p-2.5 rounded-xl border border-slate-200 hover:border-blue-400 bg-white text-left transition-colors"
                      >
                        <div className="font-mono-tabular text-xs font-semibold text-slate-900">
                          {formatCurrencyAmount(step, fromCode)}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-blue-700 mt-0.5">
                          {formatCurrencyAmount(converted, toCode)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* SECTION 02: SMART TIP & SPLIT BILL FOR DINING ABROAD */}
          {showDining && (
            <section
              aria-labelledby="section-smart-tip"
              className={showTranslate ? 'pt-6 border-t border-slate-200 space-y-4' : 'space-y-4'}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Utensils className="w-4 h-4 text-blue-600" />
                    <h3 id="section-smart-tip" className="text-base font-bold text-slate-900">
                      02. Smart Tip & Split Bill
                    </h3>
                  </div>
                  <p data-testid="tip-custom-guidance" className="text-xs text-slate-600 mt-1">
                    {smartGuide.summary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setServiceIncluded(false);
                    setTipPercent(smartGuide.recommendedTipPercent);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 whitespace-nowrap"
                >
                  Apply Local Tip ({smartGuide.recommendedTipPercent}%)
                </button>
              </div>

              {/* Smart Dining Toggles */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={serviceIncluded}
                  onClick={() => setServiceIncluded((v) => !v)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    serviceIncluded
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Service Already Included (0% tip)
                </button>

                <button
                  type="button"
                  aria-pressed={roundUpTotal}
                  onClick={() => setRoundUpTotal((v) => !v)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    roundUpTotal
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Round Up Cash (nearest {formatCurrencyAmount(smartGuide.cashRoundStep, fromCode)})
                </button>
              </div>

              {/* Tip % + Split Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600">Dining Tip Percentage</span>
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="custom-tip-input" className="text-xs text-slate-500">
                        Custom
                      </label>
                      <input
                        id="custom-tip-input"
                        type="number"
                        min={0}
                        max={50}
                        step={0.5}
                        disabled={serviceIncluded}
                        value={serviceIncluded ? 0 : tipPercent}
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          setTipPercent(Number.isFinite(parsed) ? Math.max(0, Math.min(50, parsed)) : 0);
                        }}
                        aria-label="Custom tip percentage"
                        className="w-16 px-2 py-1 rounded-lg border border-slate-200 bg-white font-mono-tabular text-xs font-semibold text-slate-900 disabled:opacity-50"
                      />
                      <span className="text-xs text-slate-500">%</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {TIP_PRESETS.map((pct) => {
                      const active = !serviceIncluded && tipPercent === pct;
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => {
                            setServiceIncluded(false);
                            setTipPercent(pct);
                          }}
                          className={`min-h-[40px] rounded-xl font-mono-tabular text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {pct}%
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600">Split Between Diners</span>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-900">
                      {splitCount} {splitCount === 1 ? 'person' : 'people'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Decrease diners"
                      onClick={() => setSplitCount((c) => Math.max(1, c - 1))}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <div className="flex-1 grid grid-cols-5 gap-1">
                      {SPLIT_QUICK_OPTIONS.map((ways) => (
                        <button
                          key={ways}
                          type="button"
                          onClick={() => setSplitCount(ways)}
                          className={`min-h-[40px] rounded-xl font-mono-tabular text-xs font-semibold border transition-colors ${
                            splitCount === ways
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {ways}×
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Increase diners"
                      onClick={() => setSplitCount((c) => Math.min(20, c + 1))}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Dining Bill & Split Breakdown */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4 items-center">
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-4 text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono-tabular font-medium text-slate-900">
                      {formatCurrencyAmount(breakdown.baseSourceAmount, fromCode)} ·{' '}
                      {formatCurrencyAmount(breakdown.convertedBase, toCode)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 text-slate-600">
                    <span>
                      {serviceIncluded
                        ? 'Tip (Service Included)'
                        : `Tip (${breakdown.effectiveTipPercent}%)`}
                    </span>
                    <span className="font-mono-tabular font-medium text-slate-900">
                      {formatCurrencyAmount(breakdown.tipSource, fromCode)} ·{' '}
                      {formatCurrencyAmount(breakdown.tipConverted, toCode)}
                    </span>
                  </div>
                  {breakdown.roundUpDeltaSource > 0 && (
                    <div className="flex justify-between gap-4 text-slate-600">
                      <span>Cash Round-Up</span>
                      <span className="font-mono-tabular font-medium text-slate-900">
                        +{formatCurrencyAmount(breakdown.roundUpDeltaSource, fromCode)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-4 pt-1.5 border-t border-slate-200/80 font-semibold text-slate-900">
                    <span>Total Dining Bill</span>
                    <span className="font-mono-tabular">
                      {formatCurrencyAmount(breakdown.totalSource, fromCode)} ·{' '}
                      <span data-testid="converted-total">
                        {formatCurrencyAmount(breakdown.totalConverted, toCode)}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="sm:pl-4 sm:border-l sm:border-slate-200 sm:text-right">
                  <div className="text-xs font-medium text-slate-500">
                    Each Diner Pays ({splitCount} {splitCount === 1 ? 'way' : 'ways'})
                  </div>
                  <div
                    data-testid="dining-per-person"
                    className="font-display font-mono-tabular text-2xl font-bold text-blue-600 mt-0.5"
                  >
                    {formatCurrencyAmount(breakdown.perPersonConverted, toCode)}
                  </div>
                  <div className="font-mono-tabular text-xs font-semibold text-slate-700">
                    {formatCurrencyAmount(breakdown.perPersonSource, fromCode)} / person
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* SECTION 03: SHOPPING & BILL ARITHMETIC CALCULATOR */}
          {showCalculator && (
            <section
              aria-labelledby="section-calculator"
              className={
                showTranslate || showDining ? 'pt-6 border-t border-slate-200 space-y-4' : 'space-y-4'
              }
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 id="section-calculator" className="text-base font-bold text-slate-900">
                    03. Shopping & Bill Calculator
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Add shared dishes, market purchases, or tax multipliers before converting.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[1.15fr_0.85fr] gap-4 items-start">
                {/* Keypad */}
                <div className="grid grid-cols-4 gap-1.5">
                  {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '.', '0', 'BACK', '+'].map(
                    (key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleCalcKey(key)}
                        aria-label={key === 'BACK' ? 'Backspace' : `Key ${key}`}
                        className={`min-h-[44px] rounded-xl font-mono-tabular text-sm font-semibold transition-colors border flex items-center justify-center ${
                          ['/', '*', '-', '+'].includes(key)
                            ? 'bg-slate-100 border-slate-200 text-blue-700 hover:bg-slate-200'
                            : 'bg-white border-slate-200 text-slate-900 hover:bg-slate-50'
                        }`}
                      >
                        {key === 'BACK' ? (
                          <Delete className="w-4 h-4" />
                        ) : key === '*' ? (
                          '×'
                        ) : key === '/' ? (
                          '÷'
                        ) : (
                          key
                        )}
                      </button>
                    )
                  )}
                </div>

                {/* Expression Display + Evaluation + Transfer Action */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div>
                    <label htmlFor="calc-expression-input" className="block text-xs font-medium text-slate-500 mb-1">
                      Expression ({fromCode})
                    </label>
                    <input
                      id="calc-expression-input"
                      type="text"
                      value={calcExpression}
                      onChange={(e) => setCalcExpression(e.target.value)}
                      placeholder="0"
                      className="w-full min-h-[42px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-mono-tabular text-base font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-slate-500">Calculated Sum</span>
                    <div className="text-right">
                      <div
                        data-testid="calc-display"
                        className="font-mono-tabular text-xl font-bold text-slate-900"
                      >
                        {formatCurrencyAmount(calcResult, fromCode)}
                      </div>
                      <div className="font-mono-tabular text-xs font-medium text-blue-700">
                        ≈ {formatCurrencyAmount(calcResult * effectiveRate, toCode)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleCalcKey('C')}
                      className="min-h-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCalcKey('=')}
                      aria-label="Evaluate expression"
                      className="min-h-[40px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 font-mono-tabular text-sm font-bold text-slate-900"
                    >
                      =
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={applyCalcToConverter}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {sentFeedback && <Check className="w-4 h-4 text-emerald-400" />}
                    {sentFeedback ? 'Applied to Currency & Bill' : 'Use Result in Currency & Bill'}
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
