export type AppTab = 'live' | 'text' | 'photo' | 'transcripts';

export type FormalityLevel = 'casual' | 'standard' | 'formal';

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  region: string;
  rtl?: boolean;
  liveSupported: boolean;
}

export interface VoicePersonaProfile {
  id: string;
  name: string;
  mode: 'mirror' | 'cloned' | 'preset';
  baseVoiceName: string; // e.g., 'Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir', 'Aoede'
  stylePrompt: string;
  pitchSummary?: string;
  cadenceSummary?: string;
  createdAt: string;
}

export interface PresetVoiceInfo {
  id: string;
  display_name: string;
  description?: string;
  gender?: string;
  language_code?: string;
  accent?: string;
}

export interface TranscriptEntry {
  id: string;
  timestamp: string;
  elapsedMs: number;
  sourceMode: 'voice' | 'text' | 'photo' | 'offline';
  speaker: 'you' | 'partner' | 'sign';
  sourceLanguage: string;
  targetLanguage: string;
  originalText: string;
  translatedText: string;
  pronunciation?: string;
  notes?: string;
  voiceUsed?: string;
}

export interface ConversationSession {
  id: string;
  title: string;
  locationLabel: string;
  createdAt: string;
  updatedAt: string;
  languageA: string;
  languageB: string;
  entries: TranscriptEntry[];
}

export interface PhotoRegion {
  id: string;
  originalText: string;
  translatedText: string;
  pronunciation?: string;
  contextNote?: string;
  /** Normalized [ymin, xmin, ymax, xmax] in 0..1000 coordinates */
  box_2d: [number, number, number, number];
}

export interface PhotoTranslationResult {
  detectedLanguageCode: string;
  detectedLanguageName: string;
  summary: string;
  regions: PhotoRegion[];
}

export interface OfflinePhraseItem {
  id: string;
  category: 'Greetings' | 'Dining' | 'Transit' | 'Lodging' | 'Shopping' | 'Emergency';
  en: string;
  translations: Record<string, { text: string; phonetic: string }>;
}
