import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, getLanguageByCode } from '../data/languages';
import { translateOffline } from './offlineTranslate';
import {
  formatTranscriptPlainText,
  formatTranscriptMarkdown,
  formatTranscriptSRT,
  formatTranscriptJSON,
  sanitizeExportFilename,
} from './transcriptExport';
import { float32ToPcm16Base64, base64Pcm16ToFloat32 } from './audioPcm';
import { suggestCurrencyForLanguage } from '../data/currencyRates';
import {
  calculateDiningBreakdown,
  calculateSmartRoundUp,
  evaluateAmountExpression,
  formatCurrencyAmount,
  getCheatSheetSteps,
  getSmartTipGuidance,
} from './currencyMath';
import type { ConversationSession } from '../types';

test('languages catalog supports 70+ languages with live support metadata', () => {
  assert.ok(LANGUAGES.length >= 70, `Expected >= 70 languages, got ${LANGUAGES.length}`);
  const ja = getLanguageByCode('ja');
  assert.equal(ja.name, 'Japanese');
  assert.equal(ja.liveSupported, true);
  const ar = getLanguageByCode('ar');
  assert.equal(ar.rtl, true);
});

test('offline translation matches downloaded phrase packs and rejects undownloaded packs', () => {
  const ok = translateOffline('Where is the nearest train station?', 'en', 'ja', ['ja', 'es']);
  assert.equal(ok.matchedOffline, true);
  assert.ok(ok.translatedText.includes('駅'));
  assert.ok(ok.pronunciation && ok.pronunciation.includes('eki'));

  const reverse = translateOffline('Gracias', 'es', 'en', ['es']);
  assert.equal(reverse.matchedOffline, true);
  assert.equal(reverse.translatedText, 'Thank you');

  const missing = translateOffline('Hello', 'en', 'fr', ['ja']);
  assert.equal(missing.matchedOffline, false);
  assert.ok(missing.translatedText.includes('not downloaded'));
});

test('transcript exporters produce valid plain text, markdown, SRT, and JSON', () => {
  const session: ConversationSession = {
    id: 'sess-1',
    title: 'Tokyo Ramen Shop',
    locationLabel: 'Shibuya, Tokyo',
    createdAt: '2026-12-11T10:00:00.000Z',
    updatedAt: '2026-12-11T10:01:00.000Z',
    languageA: 'en',
    languageB: 'ja',
    entries: [
      {
        id: 'e1',
        timestamp: '2026-12-11T10:00:05.000Z',
        elapsedMs: 5000,
        sourceMode: 'voice',
        speaker: 'you',
        sourceLanguage: 'en',
        targetLanguage: 'ja',
        originalText: 'Two bowls of ramen, please.',
        translatedText: 'ラーメンを2杯お願いします。',
        pronunciation: 'Rāmen o nihai onegaishimasu.',
      },
    ],
  };

  const txt = formatTranscriptPlainText(session);
  assert.ok(txt.includes('Tokyo Ramen Shop'));
  assert.ok(txt.includes('Two bowls of ramen, please.'));

  const md = formatTranscriptMarkdown(session);
  assert.ok(md.includes('# Tokyo Ramen Shop'));
  assert.ok(md.includes('ラーメンを2杯お願いします。'));

  const srt = formatTranscriptSRT(session);
  assert.ok(srt.includes('00:00:05,000 --> 00:00:08,500'));

  const parsed = JSON.parse(formatTranscriptJSON(session));
  assert.equal(parsed.entries.length, 1);
  assert.equal(sanitizeExportFilename('Tokyo Ramen Shop!', 'srt'), 'tokyo-ramen-shop.srt');
});


test('PCM16 audio round-trip preserves signal polarity and range', () => {
  const input = new Float32Array([0, 0.5, -0.5, 1.0, -1.0]);
  const b64 = float32ToPcm16Base64(input);
  const output = base64Pcm16ToFloat32(b64);
  assert.equal(output.length, 5);
  assert.ok(Math.abs(output[0]) < 0.001);
  assert.ok(output[1] > 0.49 && output[1] < 0.51);
  assert.ok(output[2] < -0.49 && output[2] > -0.51);
  assert.ok(output[3] > 0.99);
  assert.ok(output[4] <= -0.99);
});

test('offline currency arithmetic parser and dining breakdown compute accurately', () => {
  assert.equal(evaluateAmountExpression('1250 + 600 * 2'), 2450);
  assert.equal(evaluateAmountExpression('100 / 4 - 5'), 20);
  assert.equal(evaluateAmountExpression('10 / 0'), 0);

  const breakdown = calculateDiningBreakdown({
    amount: 100,
    fromCode: 'USD',
    toCode: 'JPY',
    tipPercent: 15,
    splitCount: 2,
    customPairRates: { 'USD->JPY': 150 },
  });

  assert.equal(breakdown.tipSource, 15);
  assert.equal(breakdown.totalSource, 115);
  assert.equal(breakdown.totalConverted, 17250);
  assert.equal(breakdown.perPersonConverted, 8625);
  assert.equal(formatCurrencyAmount(17250, 'JPY'), '¥17,250');
  assert.equal(suggestCurrencyForLanguage('ja'), 'JPY');
  assert.deepEqual(getCheatSheetSteps('JPY'), [100, 500, 1000, 2500, 5000, 10000]);
});

test('smart dining tip guidance handles local customs, service included, and cash round-up', () => {
  const jp = getSmartTipGuidance('JPY');
  assert.equal(jp.recommendedTipPercent, 0);
  assert.equal(jp.cashRoundStep, 100);
  assert.ok(jp.summary.includes('Japan'));

  const uk = getSmartTipGuidance('GBP');
  assert.equal(uk.recommendedTipPercent, 12.5);

  assert.equal(calculateSmartRoundUp(1240, 100), 1300);

  const eurRounded = calculateDiningBreakdown({
    amount: 43,
    fromCode: 'EUR',
    toCode: 'USD',
    tipPercent: 10,
    splitCount: 2,
    roundUpTotal: true,
    customPairRates: { 'EUR->USD': 1.1 },
  });
  // 43 + 4.30 = 47.30 -> rounded up to nearest €1 = €48.00
  assert.equal(eurRounded.totalSource, 48);
  assert.equal(Number(eurRounded.roundUpDeltaSource.toFixed(2)), 0.7);
  assert.equal(eurRounded.perPersonSource, 24);

  const serviceIncluded = calculateDiningBreakdown({
    amount: 100,
    fromCode: 'GBP',
    toCode: 'USD',
    tipPercent: 15,
    splitCount: 4,
    serviceIncluded: true,
  });
  assert.equal(serviceIncluded.effectiveTipPercent, 0);
  assert.equal(serviceIncluded.tipSource, 0);
  assert.equal(serviceIncluded.perPersonSource, 25);
});

