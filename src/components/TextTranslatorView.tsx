import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  Copy,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { getLanguageByCode } from '../data/languages';
import type { FormalityLevel, TranscriptEntry, VoicePersonaProfile } from '../types';
import { translateOffline } from '../utils/offlineTranslate';
import { LanguageSelector } from './LanguageSelector';

interface TextTranslatorViewProps {
  sourceLanguage: string;
  targetLanguage: string;
  onChangeSource: (code: string) => void;
  onChangeTarget: (code: string) => void;
  onSwapLanguages: () => void;
  activeVoiceProfile: VoicePersonaProfile;
  onLogEntry: (entry: Omit<TranscriptEntry, 'id' | 'timestamp' | 'elapsedMs'>) => void;
  isOffline: boolean;
  downloadedPacks: string[];
}

const QUICK_TRAVEL_INPUTS = [
  'Where is the nearest train station?',
  'Do you have a menu with English allergens?',
  'How much does this cost?',
  'Could you please write down the address?',
];

export const TextTranslatorView: React.FC<TextTranslatorViewProps> = ({
  sourceLanguage,
  targetLanguage,
  onChangeSource,
  onChangeTarget,
  onSwapLanguages,
  activeVoiceProfile,
  onLogEntry,
  isOffline,
  downloadedPacks,
}) => {
  const [inputText, setInputText] = useState('Where is the nearest train station?');
  const [formality, setFormality] = useState<FormalityLevel>('standard');
  const [translatedText, setTranslatedText] = useState('');
  const [pronunciation, setPronunciation] = useState('');
  const [culturalNote, setCulturalNote] = useState('');
  const [detectedSource, setDetectedSource] = useState('en');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const runTranslation = async (textToTranslate: string) => {
    const trimmed = textToTranslate.trim();
    if (!trimmed) {
      setTranslatedText('');
      setPronunciation('');
      setCulturalNote('');
      return;
    }

    setErrorMsg(null);

    if (isOffline) {
      const offline = translateOffline(
        trimmed,
        sourceLanguage,
        targetLanguage,
        downloadedPacks
      );
      setTranslatedText(offline.translatedText);
      setPronunciation(offline.pronunciation ?? '');
      setCulturalNote(offline.note);
      setDetectedSource(sourceLanguage === 'auto' ? 'en' : sourceLanguage);
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/translate-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          sourceLanguage,
          targetLanguage,
          formality,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Translation failed.');
      }
      setTranslatedText(data.translatedText || '');
      setPronunciation(data.pronunciation || '');
      setCulturalNote(data.culturalNote || '');
      setDetectedSource(data.detectedSourceLanguage || sourceLanguage);
    } catch (err) {
      const offlineFallback = translateOffline(
        trimmed,
        sourceLanguage,
        targetLanguage,
        downloadedPacks
      );
      if (offlineFallback.matchedOffline) {
        setTranslatedText(offlineFallback.translatedText);
        setPronunciation(offlineFallback.pronunciation ?? '');
        setCulturalNote(`${offlineFallback.note} (Local fallback)`);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to translate text.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runTranslation(inputText);
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputText, sourceLanguage, targetLanguage, formality, isOffline]);

  const speakTranslation = async () => {
    if (!translatedText) return;
    if (isOffline) {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(translatedText);
        utter.lang = targetLanguage;
        window.speechSynthesis.speak(utter);
      }
      return;
    }

    setIsSpeaking(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: translatedText,
          voiceName: activeVoiceProfile.baseVoiceName,
          stylePrompt: activeVoiceProfile.stylePrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Speech playback failed.');
      const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
      audio.onended = () => setIsSpeaking(false);
      await audio.play();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to speak translation.');
      setIsSpeaking(false);
    }
  };

  const handleCopy = async () => {
    if (!translatedText) return;
    await navigator.clipboard.writeText(translatedText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveToTranscript = () => {
    if (!inputText.trim() || !translatedText.trim()) return;
    onLogEntry({
      sourceMode: isOffline ? 'offline' : 'text',
      speaker: 'you',
      sourceLanguage: detectedSource === 'auto' ? 'en' : detectedSource,
      targetLanguage,
      originalText: inputText.trim(),
      translatedText: translatedText.trim(),
      pronunciation: pronunciation || undefined,
      notes: culturalNote || undefined,
      voiceUsed: activeVoiceProfile.name,
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const targetLangObj = getLanguageByCode(targetLanguage);

  return (
    <div className="space-y-6">
      {/* Language Pair & Formality Controls */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3">
          <LanguageSelector
            id="text-source-lang"
            label="From"
            value={sourceLanguage}
            onChange={onChangeSource}
            includeAuto
          />

          <div className="flex justify-center">
            <button
              type="button"
              onClick={onSwapLanguages}
              disabled={sourceLanguage === 'auto'}
              aria-label="Swap text languages"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 transition-colors"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <LanguageSelector
            id="text-target-lang"
            label="To"
            value={targetLanguage}
            onChange={onChangeTarget}
            align="right"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl" role="group" aria-label="Translation formality">
            {(['casual', 'standard', 'formal'] as FormalityLevel[]).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setFormality(level)}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg capitalize transition-colors whitespace-nowrap ${
                  formality === level
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {level}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-500">
            {isOffline ? (
              <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                <WifiOff className="w-3.5 h-3.5" />
                Offline phrasebook engine
              </span>
            ) : (
              <span>Real-time translation · 75+ languages</span>
            )}
          </div>
        </div>
      </section>

      {errorMsg && (
        <div role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Dual Pane Text Translation */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between min-h-[260px]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <label htmlFor="text-translate-input" className="text-xs font-medium text-slate-500">
              Type or paste message
              {sourceLanguage === 'auto' && detectedSource && (
                <span> · Detected {getLanguageByCode(detectedSource).name}</span>
              )}
            </label>
            {inputText && (
              <button
                type="button"
                onClick={() => setInputText('')}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Clear
              </button>
            )}
          </div>

          <textarea
            id="text-translate-input"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type anything to translate in real time..."
            rows={5}
            className="w-full flex-1 resize-none bg-transparent text-lg text-slate-900 placeholder:text-slate-400 focus:outline-none leading-relaxed"
          />

          <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-1.5">
            {QUICK_TRAVEL_INPUTS.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => setInputText(phrase)}
                className="px-2.5 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors text-left"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between min-h-[260px]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-medium text-slate-500">
              {targetLangObj.name} Translation
            </span>
            <span className="font-mono-tabular text-xs text-slate-400">
              {isLoading ? 'Translating...' : targetLangObj.code.toUpperCase()}
            </span>
          </div>

          <div className="flex-1 my-2" dir={targetLangObj.rtl ? 'rtl' : 'ltr'}>
            {translatedText ? (
              <div className="space-y-2.5">
                <p className="font-display text-2xl font-semibold text-slate-900 leading-snug">
                  {translatedText}
                </p>
                {pronunciation && (
                  <p className="text-sm text-slate-600 italic">{pronunciation}</p>
                )}
                {culturalNote && (
                  <p className="text-xs text-slate-500 pt-1">{culturalNote}</p>
                )}
              </div>
            ) : (
              <p className="text-base text-slate-400">
                Real-time translation and pronunciation guide will appear here.
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void speakTranslation()}
              disabled={!translatedText || isSpeaking}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4" />
              {isSpeaking ? 'Speaking...' : `Speak (${activeVoiceProfile.baseVoiceName})`}
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!translatedText}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-slate-700 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy'}
            </button>

            <button
              type="button"
              onClick={handleSaveToTranscript}
              disabled={!translatedText}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-slate-700 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {savedToast ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <BookmarkPlus className="w-4 h-4" />
              )}
              {savedToast ? 'Saved' : 'Save to Transcript'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
