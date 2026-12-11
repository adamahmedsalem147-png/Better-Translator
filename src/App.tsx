import React, { useEffect, useState } from 'react';
import {
  Calculator,
  Camera,
  FileText,
  Languages,
  Mic,
  WifiOff,
} from 'lucide-react';
import { CurrencyCalculatorModal } from './components/CurrencyCalculatorModal';
import { LiveInterpreterView } from './components/LiveInterpreterView';
import { OfflineAppModal } from './components/OfflineAppModal';
import { PhotoTranslatorView } from './components/PhotoTranslatorView';
import { TextTranslatorView } from './components/TextTranslatorView';
import { TranscriptsView } from './components/TranscriptsView';
import { VoiceCloneModal } from './components/VoiceCloneModal';
import { suggestCurrencyForLanguage } from './data/currencyRates';
import { DEFAULT_VOICE_PROFILES, INITIAL_SESSIONS } from './data/seedSession';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type {
  AppTab,
  ConversationSession,
  TranscriptEntry,
  VoicePersonaProfile,
} from './types';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const browserOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<AppTab>('live');
  const [languageA, setLanguageA] = useState('en');
  const [languageB, setLanguageB] = useState('ja');
  const [textSourceLang, setTextSourceLang] = useState('auto');
  const [textTargetLang, setTextTargetLang] = useState('ja');
  const [photoTargetLang, setPhotoTargetLang] = useState('en');

  const [sessions, setSessions] = useState<ConversationSession[]>(() =>
    readStorage('parlance_sessions_v1', INITIAL_SESSIONS)
  );
  const [activeSessionId, setActiveSessionId] = useState<string>(
    () => sessions[0]?.id ?? 'session-tokyo-sample'
  );

  const [voiceProfiles, setVoiceProfiles] = useState<VoicePersonaProfile[]>(() =>
    readStorage('parlance_voice_profiles_v1', DEFAULT_VOICE_PROFILES)
  );
  const [activeVoiceId, setActiveVoiceId] = useState<string>(() =>
    readStorage('parlance_active_voice_v1', DEFAULT_VOICE_PROFILES[0].id)
  );

  const [downloadedPacks, setDownloadedPacks] = useState<string[]>(() =>
    readStorage('parlance_offline_packs_v1', ['es', 'fr', 'ja', 'de'])
  );
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(() =>
    readStorage('parlance_simulated_offline_v1', false)
  );

  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);

  const [homeCurrency, setHomeCurrency] = useState<string>(() =>
    readStorage('parlance_home_currency_v1', 'USD')
  );
  const [foreignCurrency, setForeignCurrency] = useState<string>(() =>
    readStorage('parlance_foreign_currency_v1', 'JPY')
  );
  const [customRates, setCustomRates] = useState<Record<string, number>>(() =>
    readStorage('parlance_custom_rates_v1', {})
  );

  const isOffline = !browserOnline || simulatedOffline;

  useEffect(() => {
    localStorage.setItem('parlance_sessions_v1', JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    localStorage.setItem('parlance_voice_profiles_v1', JSON.stringify(voiceProfiles));
  }, [voiceProfiles]);

  useEffect(() => {
    localStorage.setItem('parlance_active_voice_v1', JSON.stringify(activeVoiceId));
  }, [activeVoiceId]);

  useEffect(() => {
    localStorage.setItem('parlance_offline_packs_v1', JSON.stringify(downloadedPacks));
  }, [downloadedPacks]);

  useEffect(() => {
    localStorage.setItem('parlance_simulated_offline_v1', JSON.stringify(simulatedOffline));
  }, [simulatedOffline]);

  useEffect(() => {
    localStorage.setItem('parlance_home_currency_v1', JSON.stringify(homeCurrency));
  }, [homeCurrency]);

  useEffect(() => {
    localStorage.setItem('parlance_foreign_currency_v1', JSON.stringify(foreignCurrency));
  }, [foreignCurrency]);

  useEffect(() => {
    localStorage.setItem('parlance_custom_rates_v1', JSON.stringify(customRates));
  }, [customRates]);

  const activeVoiceProfile =
    voiceProfiles.find((p) => p.id === activeVoiceId) ?? voiceProfiles[0];
  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0];

  const appendEntries = (
    newItems: Array<Omit<TranscriptEntry, 'id' | 'timestamp' | 'elapsedMs'>>
  ) => {
    if (newItems.length === 0) return;
    setSessions((prev) =>
      prev.map((session) => {
        if (session.id !== activeSessionId) return session;
        const startTime = new Date(session.createdAt).getTime();
        const now = Date.now();
        const created: TranscriptEntry[] = newItems.map((item, idx) => ({
          ...item,
          id: `entry-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date(now + idx * 100).toISOString(),
          elapsedMs: Math.max(0, now - startTime + idx * 1200),
        }));
        return {
          ...session,
          updatedAt: new Date(now).toISOString(),
          entries: [...session.entries, ...created],
        };
      })
    );
  };

  const handleCreateSession = () => {
    const now = new Date().toISOString();
    const created: ConversationSession = {
      id: `session-${Date.now()}`,
      title: `Travel Conversation ${sessions.length + 1}`,
      locationLabel: 'On the road',
      createdAt: now,
      updatedAt: now,
      languageA,
      languageB,
      entries: [],
    };
    setSessions((prev) => [created, ...prev]);
    setActiveSessionId(created.id);
  };

  const handleUpdateSessionMeta = (id: string, title: string, locationLabel: string) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, title, locationLabel, updatedAt: new Date().toISOString() } : s
      )
    );
  };

  const handleDeleteEntry = (sessionId: string, entryId: string) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? { ...s, entries: s.entries.filter((e) => e.id !== entryId) }
          : s
      )
    );
  };

  const handleTogglePack = (code: string) => {
    setDownloadedPacks((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const navItems: Array<{ id: AppTab; label: string; shortLabel: string; icon: React.ReactNode }> = [
    { id: 'live', label: 'Live Voice', shortLabel: 'Voice', icon: <Mic className="w-5 h-5" /> },
    { id: 'text', label: 'Text', shortLabel: 'Text', icon: <Languages className="w-5 h-5" /> },
    { id: 'photo', label: 'Camera & Photo', shortLabel: 'Photo', icon: <Camera className="w-5 h-5" /> },
    { id: 'transcripts', label: 'Transcripts', shortLabel: 'History', icon: <FileText className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F8F8F6] text-slate-900 flex flex-col">
      {/* Top Bar Contract: [Brand title, one line] — [4 nav links] — [1 primary action] */}
      <header className="sticky top-0 z-30 h-13 md:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('live');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Parlance
        </a>

        <nav className="hidden md:flex items-center gap-6" aria-label="Interpreter modes">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setOfflineModalOpen(true)}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
              isOffline
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            {isOffline && <WifiOff className="w-3.5 h-3.5" />}
            {isOffline ? 'Offline Mode' : 'Offline & App'}
          </button>
        </div>
      </header>

      {/* Main Workspace Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 md:pb-12">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
              {activeTab === 'live' && 'Live Conversation Interpreter'}
              {activeTab === 'text' && 'Real-Time Text Translator'}
              {activeTab === 'photo' && 'Camera & Photo Translator'}
              {activeTab === 'transcripts' && 'Conversation Transcripts & Export'}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {activeTab === 'live' &&
                'Two-way real-time speech translation with live captions and voice mirroring across 75+ languages.'}
              {activeTab === 'text' &&
                'Instant translation with pronunciation guides, cloned voice playback, and offline fallback.'}
              {activeTab === 'photo' &&
                'Translate menus, street signs, and timetables from your camera or travel photos.'}
              {activeTab === 'transcripts' &&
                'Search, replay, and export your bilingual trip conversations as TXT, Markdown, SRT, or JSON.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-slate-500">
              Session: <span className="font-medium text-slate-800">{activeSession?.title}</span>
            </span>
            <button
              type="button"
              onClick={() => setCurrencyModalOpen(true)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-semibold text-slate-800 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Calculator className="w-3.5 h-3.5 text-blue-600" />
              Currency ({foreignCurrency} ↔ {homeCurrency})
            </button>
          </div>
        </div>

        {activeTab === 'live' && (
          <LiveInterpreterView
            languageA={languageA}
            languageB={languageB}
            onChangeLanguageA={setLanguageA}
            onChangeLanguageB={(code) => {
              setLanguageB(code);
              setForeignCurrency(suggestCurrencyForLanguage(code));
            }}
            onSwapLanguages={() => {
              setLanguageA(languageB);
              setLanguageB(languageA);
            }}
            activeVoiceProfile={activeVoiceProfile}
            onOpenVoiceStudio={() => setVoiceModalOpen(true)}
            onLogEntry={(entry) => appendEntries([entry])}
            recentEntries={activeSession?.entries ?? []}
            isOffline={isOffline}
            downloadedPacks={downloadedPacks}
          />
        )}

        {activeTab === 'text' && (
          <TextTranslatorView
            sourceLanguage={textSourceLang}
            targetLanguage={textTargetLang}
            onChangeSource={setTextSourceLang}
            onChangeTarget={setTextTargetLang}
            onSwapLanguages={() => {
              if (textSourceLang === 'auto') return;
              setTextSourceLang(textTargetLang);
              setTextTargetLang(textSourceLang);
            }}
            activeVoiceProfile={activeVoiceProfile}
            onLogEntry={(entry) => appendEntries([entry])}
            isOffline={isOffline}
            downloadedPacks={downloadedPacks}
          />
        )}

        {activeTab === 'photo' && (
          <PhotoTranslatorView
            targetLanguage={photoTargetLang}
            onChangeTarget={setPhotoTargetLang}
            activeVoiceProfile={activeVoiceProfile}
            onLogEntries={appendEntries}
            isOffline={isOffline}
          />
        )}

        {activeTab === 'transcripts' && (
          <TranscriptsView
            sessions={sessions}
            activeSessionId={activeSessionId}
            onSelectSession={setActiveSessionId}
            onCreateSession={handleCreateSession}
            onUpdateSessionMeta={handleUpdateSessionMeta}
            onDeleteEntry={handleDeleteEntry}
            activeVoiceProfile={activeVoiceProfile}
            isOffline={isOffline}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation */}
      <nav
        aria-label="Mobile interpreter navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-blue-600' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <VoiceCloneModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        profiles={voiceProfiles}
        activeProfileId={activeVoiceId}
        onSelectProfile={setActiveVoiceId}
        onAddProfile={(p) => setVoiceProfiles((prev) => [p, ...prev])}
        onDeleteProfile={(id) => {
          setVoiceProfiles((prev) => prev.filter((p) => p.id !== id));
          if (activeVoiceId === id) setActiveVoiceId(DEFAULT_VOICE_PROFILES[0].id);
        }}
        isOffline={isOffline}
      />

      <OfflineAppModal
        open={offlineModalOpen}
        onClose={() => setOfflineModalOpen(false)}
        simulatedOffline={simulatedOffline}
        onToggleSimulatedOffline={() => setSimulatedOffline((v) => !v)}
        browserOnline={browserOnline}
        downloadedPacks={downloadedPacks}
        onTogglePack={handleTogglePack}
      />

      <CurrencyCalculatorModal
        open={currencyModalOpen}
        onClose={() => setCurrencyModalOpen(false)}
        defaultForeignCurrency={foreignCurrency}
        homeCurrency={homeCurrency}
        onChangeHomeCurrency={setHomeCurrency}
        onChangeForeignCurrency={setForeignCurrency}
        customRates={customRates}
        onUpdateCustomRate={(fromCode, toCode, rate) => {
          const key = `${fromCode}->${toCode}`;
          const reverseKey = `${toCode}->${fromCode}`;
          setCustomRates((prev) => {
            const next = { ...prev };
            delete next[key];
            delete next[reverseKey];
            if (rate && rate > 0) {
              next[key] = rate;
            }
            return next;
          });
        }}
      />
    </div>
  );
}
