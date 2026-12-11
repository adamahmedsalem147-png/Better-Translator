import { OFFLINE_PHRASEBOOK } from '../data/offlinePacks';
import { getLanguageByCode } from '../data/languages';

export interface OfflineTranslationResult {
  translatedText: string;
  pronunciation?: string;
  matchedOffline: boolean;
  note: string;
}

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .replace(/[?.!,;:'"¿¡]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Translates text locally against cached offline phrasebooks when disconnected
 * or when Offline Mode is explicitly enabled.
 */
export function translateOffline(
  inputText: string,
  sourceLang: string,
  targetLang: string,
  downloadedPackCodes: string[]
): OfflineTranslationResult {
  const cleaned = normalizeQuery(inputText);
  if (!cleaned) {
    return {
      translatedText: '',
      matchedOffline: false,
      note: 'Enter text to translate offline.',
    };
  }

  if (sourceLang === targetLang) {
    return {
      translatedText: inputText.trim(),
      matchedOffline: true,
      note: 'Source and target languages match.',
    };
  }

  // Check if target pack (or English base) is available
  const targetIsEnglish = targetLang === 'en';
  const sourceIsEnglish = sourceLang === 'en' || sourceLang === 'auto';

  if (!targetIsEnglish && !downloadedPackCodes.includes(targetLang)) {
    const targetName = getLanguageByCode(targetLang).name;
    return {
      translatedText: `[Offline pack for ${targetName} not downloaded]`,
      matchedOffline: false,
      note: `Download the ${targetName} offline pack in Offline Mode to translate without internet.`,
    };
  }

  // 1. Direct or partial match from English -> Target
  if (sourceIsEnglish && !targetIsEnglish) {
    for (const item of OFFLINE_PHRASEBOOK) {
      const enNorm = normalizeQuery(item.en);
      if (enNorm === cleaned || enNorm.includes(cleaned) || cleaned.includes(enNorm)) {
        const entry = item.translations[targetLang];
        if (entry) {
          return {
            translatedText: entry.text,
            pronunciation: entry.phonetic,
            matchedOffline: true,
            note: `Matched from cached ${getLanguageByCode(targetLang).name} phrasebook`,
          };
        }
      }
    }

    // Token-level keyword lookup in phrasebook
    const words = cleaned.split(' ').filter((w) => w.length >= 3);
    for (const word of words) {
      for (const item of OFFLINE_PHRASEBOOK) {
        if (normalizeQuery(item.en).split(' ').includes(word)) {
          const entry = item.translations[targetLang];
          if (entry) {
            return {
              translatedText: entry.text,
              pronunciation: entry.phonetic,
              matchedOffline: true,
              note: `Closest offline phrase match for "${item.en}"`,
            };
          }
        }
      }
    }
  }

  // 2. Reverse match from Target/Foreign -> English
  if (targetIsEnglish) {
    for (const item of OFFLINE_PHRASEBOOK) {
      for (const [langCode, entry] of Object.entries(item.translations)) {
        if (sourceLang !== 'auto' && langCode !== sourceLang) continue;
        if (
          normalizeQuery(entry.text) === cleaned ||
          normalizeQuery(entry.phonetic) === cleaned ||
          normalizeQuery(entry.text).includes(cleaned)
        ) {
          return {
            translatedText: item.en,
            matchedOffline: true,
            note: `Matched from cached ${getLanguageByCode(langCode).name} phrasebook`,
          };
        }
      }
    }
  }

  return {
    translatedText: inputText.trim(),
    matchedOffline: false,
    note: 'No exact offline phrase match. Browse the Offline Phrasebook below or reconnect for full neural translation.',
  };
}
