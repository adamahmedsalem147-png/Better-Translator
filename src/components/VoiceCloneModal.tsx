import React, { useEffect, useRef, useState } from 'react';
import { Mic, Play, Square, Trash2, Upload, Volume2, X } from 'lucide-react';
import type { PresetVoiceInfo, VoicePersonaProfile } from '../types';

interface VoiceCloneModalProps {
  open: boolean;
  onClose: () => void;
  profiles: VoicePersonaProfile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  onAddProfile: (profile: VoicePersonaProfile) => void;
  onDeleteProfile: (id: string) => void;
  isOffline: boolean;
}

const SAMPLE_PROMPTS = [
  'Hello! Nice to meet you. Could you recommend your favorite local dish here?',
  'Excuse me, I am looking for the main train station. Thank you so much for your help.',
];

export const VoiceCloneModal: React.FC<VoiceCloneModalProps> = ({
  open,
  onClose,
  profiles,
  activeProfileId,
  onSelectProfile,
  onAddProfile,
  onDeleteProfile,
  isOffline,
}) => {
  const [profileName, setProfileName] = useState('My Travel Voice');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [presetVoices, setPresetVoices] = useState<PresetVoiceInfo[]>([]);
  const [testingId, setTestingId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || isOffline) return;
    fetch('/api/voices')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.voices && Array.isArray(data.voices)) {
          setPresetVoices(data.voices.slice(0, 12));
        }
      })
      .catch(() => {
        // Preset voice listing is supplemental
      });
  }, [open, isOffline]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  if (!open) return null;

  const analyzeAudioBlob = async (blob: Blob, mimeType: string) => {
    setErrorMsg(null);
    setIsAnalyzing(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = String(reader.result || '');
          resolve(result.split(',')[1] || '');
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const res = await fetch('/api/voice-profile/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: mimeType || 'audio/webm',
          profileName: profileName.trim() || 'My Cloned Voice',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not analyze voice sample.');
      }

      const newProfile: VoicePersonaProfile = {
        id: `cloned-${Date.now()}`,
        name: profileName.trim() || 'My Cloned Voice',
        mode: 'cloned',
        baseVoiceName: data.recommendedBaseVoice || 'Zephyr',
        stylePrompt: data.stylePrompt || 'Warm, natural conversational travel voice.',
        pitchSummary: data.pitchSummary,
        cadenceSummary: data.cadenceSummary,
        createdAt: new Date().toISOString(),
      };

      onAddProfile(newProfile);
      onSelectProfile(newProfile.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Voice cloning analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    if (isOffline) {
      setErrorMsg('Voice cloning analysis requires an online connection.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) window.clearInterval(timerRef.current);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 0) {
          void analyzeAudioBlob(blob, recorder.mimeType || 'audio/webm');
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 12) {
            recorder.stop();
            setIsRecording(false);
            return 12;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setErrorMsg('Microphone permission denied or unavailable. You can upload an audio sample instead.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleUploadSample = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isOffline) {
      setErrorMsg('Voice cloning analysis requires an online connection.');
      return;
    }
    void analyzeAudioBlob(file, file.type || 'audio/mp3');
  };

  const testVoiceProfile = async (profile: VoicePersonaProfile) => {
    if (isOffline) {
      const utter = new SpeechSynthesisUtterance('Hello, I am ready to translate for your trip.');
      window.speechSynthesis?.speak(utter);
      return;
    }
    setTestingId(profile.id);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'Hello! I am ready to interpret your conversation naturally.',
          voiceName: profile.baseVoiceName,
          stylePrompt: profile.stylePrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voice preview failed.');
      const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
      await audio.play();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to preview voice.');
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-clone-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="voice-clone-title" className="text-lg font-bold text-slate-900">
              Voice Cloning & Persona Studio
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mirror your natural voice live or clone a custom vocal persona for spoken translations.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice studio"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Create Cloned Voice Sample */}
          <section className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Clone Your Voice Profile
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Record 5–10 seconds or upload a voice clip to match your pitch, cadence, and timbre.
                </p>
              </div>
              <span className="font-mono-tabular text-xs text-slate-500 shrink-0">
                {isRecording ? `00:${String(recordSeconds).padStart(2, '0')} / 00:12` : '5–10s clip'}
              </span>
            </div>

            <div className="text-xs text-slate-600 bg-white border border-slate-200 rounded-xl p-3">
              Read aloud: “{SAMPLE_PROMPTS[0]}”
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="voice-profile-name" className="block text-xs font-medium text-slate-600 mb-1">
                  Profile Name
                </label>
                <input
                  id="voice-profile-name"
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="My Travel Voice"
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-end gap-2">
                {!isRecording ? (
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={startRecording}
                    className="flex-1 min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Mic className="w-4 h-4" />
                    {isAnalyzing ? 'Analyzing Voice...' : 'Record Sample'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="flex-1 min-h-[44px] px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-xl flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Square className="w-4 h-4" />
                    Stop & Clone
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleUploadSample}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isAnalyzing || isRecording}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Upload audio sample"
                  className="min-h-[44px] px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-sm font-medium rounded-xl flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  Upload
                </button>
              </div>
            </div>
          </section>

          {/* Saved & Preset Profiles */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900">
              Active Voice Profiles
            </h3>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
              {profiles.map((profile) => {
                const isActive = profile.id === activeProfileId;
                return (
                  <div
                    key={profile.id}
                    className={`p-4 flex items-center justify-between gap-3 transition-colors ${
                      isActive ? 'bg-blue-50/50' : 'bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProfile(profile.id)}
                      className="flex-1 min-w-0 text-left flex items-start gap-3"
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isActive && <span className="w-2 h-2 rounded-full bg-white" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {profile.name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {profile.mode === 'mirror'
                            ? 'Zero-shot live voice mirroring'
                            : profile.mode === 'cloned'
                            ? `Cloned persona · Base ${profile.baseVoiceName}`
                            : `Studio preset · ${profile.baseVoiceName}`}
                          {profile.pitchSummary ? ` · ${profile.pitchSummary}` : ''}
                        </div>
                        <div className="text-xs text-slate-400 mt-1 line-clamp-1">
                          {profile.stylePrompt}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void testVoiceProfile(profile)}
                        disabled={testingId === profile.id}
                        aria-label={`Preview ${profile.name}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-blue-600 transition-colors"
                      >
                        {testingId === profile.id ? (
                          <Volume2 className="w-4 h-4 text-blue-600" />
                        ) : (
                          <Play className="w-4 h-4" />
                        )}
                      </button>
                      {profile.mode === 'cloned' && (
                        <button
                          type="button"
                          onClick={() => onDeleteProfile(profile.id)}
                          aria-label={`Delete ${profile.name}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {presetVoices.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Add Studio Voice Preset
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {presetVoices.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      const existing = profiles.find(
                        (p) => p.mode === 'preset' && p.baseVoiceName === v.id
                      );
                      if (existing) {
                        onSelectProfile(existing.id);
                      } else {
                        const created: VoicePersonaProfile = {
                          id: `preset-${v.id}-${Date.now()}`,
                          name: `${v.display_name || v.id} — Studio`,
                          mode: 'preset',
                          baseVoiceName: v.id,
                          stylePrompt: v.description || 'Clear, expressive travel speech.',
                          pitchSummary: [v.gender, v.accent].filter(Boolean).join(', ') || undefined,
                          createdAt: new Date().toISOString(),
                        };
                        onAddProfile(created);
                        onSelectProfile(created.id);
                      }
                    }}
                    className="min-h-[44px] px-3 py-2 text-left rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 transition-colors"
                  >
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {v.display_name || v.id}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {[v.gender, v.accent].filter(Boolean).join(' · ') || 'Studio voice'}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
