import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Plus,
  Search,
  Share2,
  Trash2,
  Volume2,
} from 'lucide-react';
import { getLanguageByCode } from '../data/languages';
import type { ConversationSession, TranscriptEntry, VoicePersonaProfile } from '../types';
import {
  formatTranscriptJSON,
  formatTranscriptMarkdown,
  formatTranscriptPlainText,
  formatTranscriptSRT,
  sanitizeExportFilename,
} from '../utils/transcriptExport';

interface TranscriptsViewProps {
  sessions: ConversationSession[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onUpdateSessionMeta: (id: string, title: string, locationLabel: string) => void;
  onDeleteEntry: (sessionId: string, entryId: string) => void;
  activeVoiceProfile: VoicePersonaProfile;
  isOffline: boolean;
}

export const TranscriptsView: React.FC<TranscriptsViewProps> = ({
  sessions,
  activeSessionId,
  onSelectSession,
  onCreateSession,
  onUpdateSessionMeta,
  onDeleteEntry,
  activeVoiceProfile,
  isOffline,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'voice' | 'text' | 'photo'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0];

  const filteredEntries = useMemo(() => {
    if (!activeSession) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeSession.entries.filter((entry) => {
      if (filterMode !== 'all') {
        if (filterMode === 'voice' && entry.sourceMode !== 'voice' && entry.sourceMode !== 'offline') {
          return false;
        }
        if (filterMode === 'text' && entry.sourceMode !== 'text') return false;
        if (filterMode === 'photo' && entry.sourceMode !== 'photo') return false;
      }
      if (!q) return true;
      return (
        entry.originalText.toLowerCase().includes(q) ||
        entry.translatedText.toLowerCase().includes(q) ||
        (entry.pronunciation ?? '').toLowerCase().includes(q)
      );
    });
  }, [activeSession, filterMode, searchQuery]);

  if (!activeSession) {
    return null;
  }

  const triggerDownload = (ext: 'txt' | 'md' | 'srt' | 'json') => {
    let content = '';
    let mime = 'text/plain;charset=utf-8';
    if (ext === 'txt') content = formatTranscriptPlainText(activeSession);
    if (ext === 'md') {
      content = formatTranscriptMarkdown(activeSession);
      mime = 'text/markdown;charset=utf-8';
    }
    if (ext === 'srt') content = formatTranscriptSRT(activeSession);
    if (ext === 'json') {
      content = formatTranscriptJSON(activeSession);
      mime = 'application/json;charset=utf-8';
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sanitizeExportFilename(activeSession.title, ext);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setCopiedMsg(`Downloaded .${ext}`);
    window.setTimeout(() => setCopiedMsg(null), 2000);
  };

  const handleCopyAll = async () => {
    const text = formatTranscriptPlainText(activeSession);
    await navigator.clipboard.writeText(text);
    setCopiedMsg('Copied transcript');
    window.setTimeout(() => setCopiedMsg(null), 2000);
  };

  const handleShare = async () => {
    const text = formatTranscriptPlainText(activeSession);
    if (navigator.share) {
      try {
        await navigator.share({
          title: activeSession.title,
          text,
        });
        return;
      } catch {
        // fall through to copy
      }
    }
    await handleCopyAll();
  };

  const speakEntry = async (entry: TranscriptEntry) => {
    if (isOffline) {
      const utter = new SpeechSynthesisUtterance(entry.translatedText);
      utter.lang = entry.targetLanguage;
      window.speechSynthesis?.speak(utter);
      return;
    }
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: entry.translatedText,
          voiceName: activeVoiceProfile.baseVoiceName,
          stylePrompt: activeVoiceProfile.stylePrompt,
        }),
      });
      const data = await res.json();
      if (res.ok && data.audioBase64) {
        const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
        await audio.play();
      }
    } catch {
      // ignore playback error
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Sessions Sidebar */}
      <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Trip Transcripts</h2>
          <button
            type="button"
            onClick={onCreateSession}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Session
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {sessions.map((session) => {
            const isSelected = session.id === activeSession.id;
            return (
              <button
                key={session.id}
                type="button"
                onClick={() => onSelectSession(session.id)}
                className={`w-full px-4 py-3.5 text-left transition-colors ${
                  isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {session.title}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                  <span className="truncate">{session.locationLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular shrink-0">{session.entries.length} turns</span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Active Transcript & Export Panel */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="session-title-input" className="block text-xs font-medium text-slate-500 mb-1">
                Conversation Title
              </label>
              <input
                id="session-title-input"
                type="text"
                value={activeSession.title}
                onChange={(e) =>
                  onUpdateSessionMeta(activeSession.id, e.target.value, activeSession.locationLabel)
                }
                className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label htmlFor="session-location-input" className="block text-xs font-medium text-slate-500 mb-1">
                Location
              </label>
              <input
                id="session-location-input"
                type="text"
                value={activeSession.locationLabel}
                onChange={(e) =>
                  onUpdateSessionMeta(activeSession.id, activeSession.title, e.target.value)
                }
                className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Export Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              {(['txt', 'md', 'srt', 'json'] as const).map((ext) => (
                <button
                  key={ext}
                  type="button"
                  onClick={() => triggerDownload(ext)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  Export .{ext.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyAll()}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
              >
                {copiedMsg ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedMsg || 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
            </div>
          </div>

          {/* Search & Mode Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversation history..."
                aria-label="Search transcript entries"
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl" role="group" aria-label="Filter transcript by source">
              {(['all', 'voice', 'text', 'photo'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg capitalize transition-colors whitespace-nowrap ${
                    filterMode === mode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Entries List */}
        {filteredEntries.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No matching transcript entries yet. Speak, translate text, or scan a photo to log entries here.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredEntries.map((entry) => {
              const srcName = getLanguageByCode(entry.sourceLanguage).name;
              const tgtName = getLanguageByCode(entry.targetLanguage).name;
              return (
                <div key={entry.id} className="p-5 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">
                        {entry.speaker === 'you'
                          ? 'Traveler'
                          : entry.speaker === 'partner'
                          ? 'Local Speaker'
                          : 'Sign / Photo'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{entry.sourceMode}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {srcName} → {tgtName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {new Date(entry.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>

                    <div className="text-sm text-slate-600">{entry.originalText}</div>
                    <div className="text-base font-semibold text-slate-900">
                      {entry.translatedText}
                    </div>
                    {entry.pronunciation && (
                      <div className="text-xs text-slate-500 italic">{entry.pronunciation}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void speakEntry(entry)}
                      aria-label={`Play translation: ${entry.translatedText}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(activeSession.id, entry.id)}
                      aria-label="Delete transcript entry"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
