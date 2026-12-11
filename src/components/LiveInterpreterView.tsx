import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  FlipVertical2,
  Mic,
  MicOff,
  SlidersHorizontal,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { getLanguageByCode } from '../data/languages';
import { OFFLINE_PHRASEBOOK } from '../data/offlinePacks';
import type { TranscriptEntry, VoicePersonaProfile } from '../types';
import { base64Pcm16ToFloat32, float32ToPcm16Base64 } from '../utils/audioPcm';
import { LanguageSelector } from './LanguageSelector';

interface LiveInterpreterViewProps {
  languageA: string;
  languageB: string;
  onChangeLanguageA: (code: string) => void;
  onChangeLanguageB: (code: string) => void;
  onSwapLanguages: () => void;
  activeVoiceProfile: VoicePersonaProfile;
  onOpenVoiceStudio: () => void;
  onLogEntry: (entry: Omit<TranscriptEntry, 'id' | 'timestamp' | 'elapsedMs'>) => void;
  recentEntries: TranscriptEntry[];
  isOffline: boolean;
  downloadedPacks: string[];
}

export const LiveInterpreterView: React.FC<LiveInterpreterViewProps> = ({
  languageA,
  languageB,
  onChangeLanguageA,
  onChangeLanguageB,
  onSwapLanguages,
  activeVoiceProfile,
  onOpenVoiceStudio,
  onLogEntry,
  recentEntries,
  isOffline,
  downloadedPacks,
}) => {
  const [activeSpeaker, setActiveSpeaker] = useState<'you' | 'partner'>('you');
  const [isListening, setIsListening] = useState(false);
  const [statusText, setStatusText] = useState('Ready to interpret');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [flipPartner, setFlipPartner] = useState(false);
  const [liveInputCaption, setLiveInputCaption] = useState('');
  const [liveOutputCaption, setLiveOutputCaption] = useState('');
  const [micLevel, setMicLevel] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const activeSpeakerRef = useRef(activeSpeaker);
  const languageARef = useRef(languageA);
  const languageBRef = useRef(languageB);
  const inputBufferRef = useRef('');
  const outputBufferRef = useRef('');
  const activeVoiceNameRef = useRef(activeVoiceProfile.name);

  useEffect(() => {
    activeSpeakerRef.current = activeSpeaker;
  }, [activeSpeaker]);

  useEffect(() => {
    languageARef.current = languageA;
    languageBRef.current = languageB;
  }, [languageA, languageB]);

  useEffect(() => {
    activeVoiceNameRef.current = activeVoiceProfile.name;
  }, [activeVoiceProfile.name]);

  const stopPlaybackQueue = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (outputAudioCtxRef.current) {
      nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  };

  const playPcm24kChunk = (base64Data: string) => {
    const ctx = outputAudioCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const samples = base64Pcm16ToFloat32(base64Data);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  };

  const flushCompletedTurn = () => {
    const orig = inputBufferRef.current.trim();
    const trans = outputBufferRef.current.trim();
    if (!orig && !trans) return;
    const speaker = activeSpeakerRef.current;
    const srcLang = speaker === 'you' ? languageARef.current : languageBRef.current;
    const tgtLang = speaker === 'you' ? languageBRef.current : languageARef.current;

    onLogEntry({
      sourceMode: 'voice',
      speaker,
      sourceLanguage: srcLang,
      targetLanguage: tgtLang,
      originalText: orig || '...',
      translatedText: trans || '...',
      voiceUsed: activeVoiceNameRef.current,
    });

    inputBufferRef.current = '';
    outputBufferRef.current = '';
  };

  const stopSession = () => {
    flushCompletedTurn();

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (inputAudioCtxRef.current) {
      void inputAudioCtxRef.current.close();
      inputAudioCtxRef.current = null;
    }
    stopPlaybackQueue();
    if (outputAudioCtxRef.current) {
      void outputAudioCtxRef.current.close();
      outputAudioCtxRef.current = null;
    }
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'stop' }));
      }
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsListening(false);
    setMicLevel(0);
    setStatusText('Ready to interpret');
  };

  useEffect(() => {
    return () => {
      stopSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startSession = async (speaker: 'you' | 'partner') => {
    if (isOffline) {
      setErrorMsg('Live streaming requires internet. Use the offline quick-speak phrases below.');
      return;
    }

    stopSession();
    setErrorMsg(null);
    setActiveSpeaker(speaker);
    activeSpeakerRef.current = speaker;
    setLiveInputCaption('');
    setLiveOutputCaption('');
    inputBufferRef.current = '';
    outputBufferRef.current = '';

    const targetLanguageCode = speaker === 'you' ? languageB : languageA;
    const targetLangName = getLanguageByCode(targetLanguageCode).name;

    try {
      setStatusText('Connecting microphone...');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      mediaStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live-translate`);
      wsRef.current = ws;

      ws.onopen = () => {
        setStatusText(`Connecting live interpreter (${targetLangName})...`);
        ws.send(
          JSON.stringify({
            type: 'start',
            targetLanguageCode,
            mirrorVoice: activeVoiceProfile.mode === 'mirror',
            voiceName: activeVoiceProfile.baseVoiceName,
          })
        );
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ready') {
          setIsListening(true);
          setStatusText(`Listening · Translating to ${targetLangName}`);
        } else if (msg.type === 'inputTranscript' && msg.text) {
          inputBufferRef.current = `${inputBufferRef.current} ${msg.text}`.trim();
          setLiveInputCaption(inputBufferRef.current);
        } else if (msg.type === 'outputTranscript' && msg.text) {
          outputBufferRef.current = `${outputBufferRef.current} ${msg.text}`.trim();
          setLiveOutputCaption(outputBufferRef.current);
        } else if (msg.type === 'audio' && msg.data) {
          playPcm24kChunk(msg.data);
        } else if (msg.type === 'interrupted') {
          stopPlaybackQueue();
        } else if (msg.type === 'turnComplete') {
          flushCompletedTurn();
        } else if (msg.type === 'error') {
          setErrorMsg(msg.message || 'Live translation connection error.');
          stopSession();
        }
      };

      ws.onerror = () => {
        setErrorMsg('WebSocket connection error while reaching live interpreter.');
        stopSession();
      };

      ws.onclose = () => {
        setIsListening(false);
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      source.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        const channel = e.inputBuffer.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < channel.length; i++) {
          sum += Math.abs(channel[i]);
        }
        const avg = sum / channel.length;
        setMicLevel(Math.min(1, avg * 8));

        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          const base64 = float32ToPcm16Base64(channel);
          wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
        }
      };
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `${err.message}. Check microphone permissions or use Text mode if no microphone is attached.`
          : 'Microphone access is unavailable in this browser. Use Text mode if no microphone is attached.'
      );
      stopSession();
    }
  };

  const handleSpeakerSwitch = (speaker: 'you' | 'partner') => {
    if (isListening && activeSpeaker === speaker) {
      stopSession();
      return;
    }
    void startSession(speaker);
  };

  const speakOfflinePhrase = (text: string, langCode: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = langCode;
    window.speechSynthesis.speak(utter);
    onLogEntry({
      sourceMode: 'offline',
      speaker: 'you',
      sourceLanguage: 'en',
      targetLanguage: langCode,
      originalText: text,
      translatedText: text,
      voiceUsed: 'Offline Device Speech',
    });
  };

  const langAObj = getLanguageByCode(languageA);
  const langBObj = getLanguageByCode(languageB);
  const latestVoiceEntries = recentEntries.slice(-4).reverse();

  return (
    <div className="space-y-6">
      {/* Language Pair Control Strip */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3">
          <LanguageSelector
            id="live-lang-a"
            label="You speak"
            value={languageA}
            onChange={(code) => {
              if (isListening) stopSession();
              onChangeLanguageA(code);
            }}
          />

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                if (isListening) stopSession();
                onSwapLanguages();
              }}
              aria-label="Swap languages"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <LanguageSelector
            id="live-lang-b"
            label="Local speaker"
            value={languageB}
            onChange={(code) => {
              if (isListening) stopSession();
              onChangeLanguageB(code);
            }}
            align="right"
          />
        </div>

        {/* Voice Persona & View Options Strip */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onOpenVoiceStudio}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 hover:border-blue-400 bg-slate-50 hover:bg-blue-50/40 text-xs font-medium text-slate-800 flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
              Voice: {activeVoiceProfile.name}
            </button>
            <span className="hidden sm:inline text-xs text-slate-500 truncate">
              {activeVoiceProfile.mode === 'mirror'
                ? 'Mirrors speaker tone & cadence live'
                : `Active base ${activeVoiceProfile.baseVoiceName}`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setFlipPartner((f) => !f)}
            aria-pressed={flipPartner}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              flipPartner
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
            Face-to-Face Flip
          </button>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Primary Focal Anchor: Dual-Sided Live Caption Stage */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Partner / Target Output Caption Card */}
        <div
          className={`bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between min-h-[180px] sm:min-h-[250px] transition-transform duration-200 ${
            flipPartner ? 'rotate-180' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium text-slate-500">
              {activeSpeaker === 'you' ? langBObj.name : langAObj.name} · Translated Output
            </div>
            <span className="font-mono-tabular text-xs text-slate-400">
              {activeSpeaker === 'you' ? langBObj.code.toUpperCase() : langAObj.code.toUpperCase()}
            </span>
          </div>

          <div
            className="my-6 flex-1 flex items-center"
            dir={
              (activeSpeaker === 'you' ? langBObj.rtl : langAObj.rtl) ? 'rtl' : 'ltr'
            }
          >
            {liveOutputCaption ? (
              <p className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 leading-snug text-balance">
                {liveOutputCaption}
              </p>
            ) : (
              <p className="text-lg text-slate-400 leading-relaxed">
                {isListening
                  ? 'Listening for speech to translate...'
                  : 'Tap a speaker button below to begin real-time voice translation with live captions.'}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
            <span>
              {isListening
                ? statusText
                : isOffline
                ? 'Offline Mode active'
                : '24kHz voice playback ready'}
            </span>
            {isListening && (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                Live
              </span>
            )}
          </div>
        </div>

        {/* Speaker / Original Input Caption Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between min-h-[180px] sm:min-h-[250px]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium text-slate-500">
              {activeSpeaker === 'you' ? langAObj.name : langBObj.name} · Spoken Input
            </div>
            <span className="font-mono-tabular text-xs text-slate-400">
              {activeSpeaker === 'you' ? langAObj.code.toUpperCase() : langBObj.code.toUpperCase()}
            </span>
          </div>

          <div
            className="my-6 flex-1 flex items-center"
            dir={
              (activeSpeaker === 'you' ? langAObj.rtl : langBObj.rtl) ? 'rtl' : 'ltr'
            }
          >
            {liveInputCaption ? (
              <p className="font-display text-xl sm:text-2xl font-medium text-slate-800 leading-snug">
                {liveInputCaption}
              </p>
            ) : (
              <p className="text-base text-slate-400 leading-relaxed">
                Your live spoken transcript appears here word by word as you speak.
              </p>
            )}
          </div>

          {/* Real Mic Audio Level Meter */}
          <div className="space-y-2 pt-3 border-t border-slate-100">
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-transform duration-75 origin-left"
                style={{ transform: `scaleX(${isListening ? Math.max(0.04, micLevel) : 0})` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>16kHz PCM microphone stream</span>
              <span className="font-mono-tabular">
                {isListening ? `${Math.round(micLevel * 100)}% input` : 'Idle'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Two-Way Push/Toggle Speaker Controls */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => handleSpeakerSwitch('you')}
          className={`min-h-[60px] px-5 py-3.5 rounded-2xl font-medium flex items-center justify-between gap-4 transition-colors border ${
            isListening && activeSpeaker === 'you'
              ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm'
              : 'bg-blue-600 border-blue-700 text-white hover:bg-blue-700'
          }`}
        >
          <div className="text-left min-w-0">
            <div className="text-xs opacity-90 truncate">
              {isListening && activeSpeaker === 'you' ? 'Tap to stop' : 'Tap to speak'}
            </div>
            <div className="text-base font-semibold truncate">
              {langAObj.name} → {langBObj.name}
            </div>
          </div>
          <span className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            {isListening && activeSpeaker === 'you' ? (
              <MicOff className="w-5 h-5" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSpeakerSwitch('partner')}
          className={`min-h-[60px] px-5 py-3.5 rounded-2xl font-medium flex items-center justify-between gap-4 transition-colors border ${
            isListening && activeSpeaker === 'partner'
              ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm'
              : 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          <div className="text-left min-w-0">
            <div className="text-xs opacity-85 truncate">
              {isListening && activeSpeaker === 'partner' ? 'Tap to stop' : 'Tap for partner'}
            </div>
            <div className="text-base font-semibold truncate">
              {langBObj.name} → {langAObj.name}
            </div>
          </div>
          <span className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            {isListening && activeSpeaker === 'partner' ? (
              <MicOff className="w-5 h-5" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
          </span>
        </button>
      </section>

      {/* Offline Quick-Speak Fallback when Offline */}
      {isOffline && (
        <section className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
            <WifiOff className="w-4 h-4" />
            Offline Quick-Speak Phrases ({langBObj.name})
          </div>
          <p className="text-xs text-amber-800">
            {downloadedPacks.includes(languageB)
              ? `Using cached ${langBObj.name} phrase pack for instant spoken playback.`
              : `No offline pack downloaded for ${langBObj.name}. Open Offline & App to download packs.`}
          </p>
          {downloadedPacks.includes(languageB) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {OFFLINE_PHRASEBOOK.slice(0, 6).map((item) => {
                const tr = item.translations[languageB];
                if (!tr) return null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => speakOfflinePhrase(tr.text, languageB)}
                    className="min-h-[48px] px-3.5 py-2.5 bg-white border border-amber-200 rounded-xl text-left flex items-center justify-between gap-2 hover:bg-amber-100/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{tr.text}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {item.en} · {tr.phonetic}
                      </div>
                    </div>
                    <Volume2 className="w-4 h-4 text-amber-700 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Recent Conversation Turns */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Recent Conversation Captions</h3>
          <span className="font-mono-tabular text-xs text-slate-500">
            {recentEntries.length} turns saved
          </span>
        </div>
        {latestVoiceEntries.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Completed spoken turns are logged automatically for export.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {latestVoiceEntries.map((entry) => (
              <div key={entry.id} className="px-5 py-3.5 space-y-1">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">
                    {entry.speaker === 'you' ? 'Traveler' : entry.speaker === 'partner' ? 'Local' : 'Sign'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {entry.sourceLanguage.toUpperCase()} → {entry.targetLanguage.toUpperCase()}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {new Date(entry.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div className="text-sm text-slate-600">{entry.originalText}</div>
                <div className="text-base font-medium text-slate-900">{entry.translatedText}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
