import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  Check,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Upload,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { getLanguageByCode } from '../data/languages';
import type { PhotoRegion, PhotoTranslationResult, TranscriptEntry, VoicePersonaProfile } from '../types';
import { LanguageSelector } from './LanguageSelector';

interface PhotoTranslatorViewProps {
  targetLanguage: string;
  onChangeTarget: (code: string) => void;
  activeVoiceProfile: VoicePersonaProfile;
  onLogEntries: (entries: Array<Omit<TranscriptEntry, 'id' | 'timestamp' | 'elapsedMs'>>) => void;
  isOffline: boolean;
}

const SAMPLE_TRAVEL_PHOTOS = [
  {
    id: 'tokyo-menu',
    title: 'Tokyo Ramen Menu',
    subtitle: 'Japanese · Street food board',
    src: '/src/assets/images/sample_tokyo_menu_1796980206220.jpg',
  },
  {
    id: 'paris-cafe',
    title: 'Paris Bistro Slate',
    subtitle: 'French · Daily chalkboard',
    src: '/src/assets/images/sample_paris_cafe_1796980215522.jpg',
  },
  {
    id: 'berlin-sign',
    title: 'Berlin U-Bahn Sign',
    subtitle: 'German · Station platform',
    src: '/src/assets/images/sample_berlin_sign_1796980205296.jpg',
  },
];

export const PhotoTranslatorView: React.FC<PhotoTranslatorViewProps> = ({
  targetLanguage,
  onChangeTarget,
  activeVoiceProfile,
  onLogEntries,
  isOffline,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string>(SAMPLE_TRAVEL_PHOTOS[0].src);
  const [cameraActive, setCameraActive] = useState(false);
  const [autoScan, setAutoScan] = useState(false);
  const [showOverlay, setShowOverlay] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<PhotoTranslationResult | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const autoTimerRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (autoTimerRef.current) {
      window.clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    setAutoScan(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const translateImageBase64 = async (imageBase64: string, mimeType: string) => {
    if (isOffline) {
      setErrorMsg('Photo & camera translation requires an active internet connection.');
      return;
    }
    setIsScanning(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/translate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          targetLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not translate photo.');
      setResult(data);
      setSelectedRegionId(data.regions?.[0]?.id ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image translation failed.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleSamplePhoto = async (src: string) => {
    stopCamera();
    setImgFailed(false);
    setPreviewUrl(src);
    setResult(null);
    try {
      const response = await fetch(src);
      const blob = await response.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      await translateImageBase64(base64, blob.type || 'image/jpeg');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load sample image.');
    }
  };

  const handleUploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    setImgFailed(false);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = String(reader.result || '').split(',')[1] || '';
      void translateImageBase64(base64, file.type || 'image/jpeg');
    };
    reader.readAsDataURL(file);
  };

  const captureCameraFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setPreviewUrl(dataUrl);
    setImgFailed(false);
    const base64 = dataUrl.split(',')[1] || '';
    void translateImageBase64(base64, 'image/jpeg');
  };

  const startCamera = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 40);
    } catch {
      setErrorMsg('Camera unavailable or permission denied. Upload a photo or test a sample travel photo below.');
    }
  };

  useEffect(() => {
    if (cameraActive && autoScan) {
      autoTimerRef.current = window.setInterval(() => {
        captureCameraFrame();
      }, 4500);
      return () => {
        if (autoTimerRef.current) window.clearInterval(autoTimerRef.current);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraActive, autoScan, targetLanguage]);

  const speakRegion = async (region: PhotoRegion) => {
    if (isOffline) {
      const utter = new SpeechSynthesisUtterance(region.translatedText);
      utter.lang = targetLanguage;
      window.speechSynthesis?.speak(utter);
      return;
    }
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: region.translatedText,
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
      // ignore playback interruption
    }
  };

  const handleSaveAll = () => {
    if (!result || result.regions.length === 0) return;
    onLogEntries(
      result.regions.map((r) => ({
        sourceMode: 'photo',
        speaker: 'sign',
        sourceLanguage: result.detectedLanguageCode || 'auto',
        targetLanguage,
        originalText: r.originalText,
        translatedText: r.translatedText,
        pronunciation: r.pronunciation || undefined,
        notes: r.contextNote || undefined,
      }))
    );
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const targetLangObj = getLanguageByCode(targetLanguage);

  return (
    <div className="space-y-6">
      {/* Camera & Photo Controls */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="w-full sm:w-64">
          <LanguageSelector
            id="photo-target-lang"
            label="Translate photo into"
            value={targetLanguage}
            onChange={onChangeTarget}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!cameraActive ? (
            <button
              type="button"
              onClick={() => void startCamera()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              Open Live Camera
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={captureCameraFrame}
                disabled={isScanning}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                {isScanning ? 'Translating...' : 'Capture & Translate'}
              </button>
              <button
                type="button"
                onClick={() => setAutoScan((v) => !v)}
                aria-pressed={autoScan}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                  autoScan
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {autoScan ? 'Live Auto-Scan: On' : 'Live Auto-Scan: Off'}
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <VideoOff className="w-4 h-4" />
                Stop Camera
              </button>
            </>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadPhoto}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            Upload Photo
          </button>
        </div>
      </section>

      {/* Sample Travel Photos Strip */}
      <section className="space-y-2">
        <div className="text-xs font-medium text-slate-500">
          Try instant photo translation on travel scenes:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {SAMPLE_TRAVEL_PHOTOS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => void handleSamplePhoto(sample.src)}
              className={`group text-left p-2.5 rounded-2xl border bg-white hover:border-blue-400 transition-colors flex items-center gap-3 ${
                previewUrl === sample.src ? 'border-blue-600' : 'border-slate-200'
              }`}
            >
              <img
                src={sample.src}
                alt={sample.title}
                referrerPolicy="no-referrer"
                className="w-16 h-12 object-cover rounded-lg bg-slate-100 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">{sample.title}</div>
                <div className="text-xs text-slate-500 truncate">{sample.subtitle}</div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {errorMsg && (
        <div role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Photo Viewport + Extracted Translations */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              {cameraActive
                ? 'Live Camera Viewfinder'
                : result
                ? `${result.detectedLanguageName} → ${targetLangObj.name}`
                : 'Photo Preview'}
            </span>
            <div className="flex items-center gap-2">
              {result && result.regions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowOverlay((v) => !v)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
                >
                  {showOverlay ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showOverlay ? 'Hide Overlay' : 'Show Overlay'}
                </button>
              )}
              {!cameraActive && previewUrl && (
                <button
                  type="button"
                  onClick={() => void handleSamplePhoto(previewUrl)}
                  disabled={isScanning}
                  className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
                >
                  {isScanning ? 'Scanning...' : 'Translate Photo'}
                </button>
              )}
            </div>
          </div>

          <div className="relative bg-slate-950 flex items-center justify-center min-h-[320px]">
            {cameraActive ? (
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full max-h-[520px] object-contain"
              />
            ) : imgFailed ? (
              <div className="p-10 text-center text-slate-400 space-y-2">
                <ImageIcon className="w-10 h-10 mx-auto opacity-50" />
                <div className="text-sm">Upload a menu or sign photo to translate</div>
              </div>
            ) : (
              <img
                src={previewUrl}
                alt="Selected travel photo for translation"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full max-h-[520px] object-contain block"
              />
            )}

            {/* AR Translation Overlay Boxes */}
            {!cameraActive && showOverlay && result?.regions?.length ? (
              <div className="absolute inset-0 pointer-events-none">
                {result.regions.map((region) => {
                  const [ymin, xmin, ymax, xmax] = region.box_2d ?? [0, 0, 0, 0];
                  if (xmax <= xmin || ymax <= ymin) return null;
                  const top = `${Math.max(0, Math.min(95, ymin / 10))}%`;
                  const left = `${Math.max(0, Math.min(95, xmin / 10))}%`;
                  const width = `${Math.max(8, Math.min(100 - xmin / 10, (xmax - xmin) / 10))}%`;
                  const isSelected = region.id === selectedRegionId;
                  return (
                    <button
                      key={region.id}
                      type="button"
                      onClick={() => setSelectedRegionId(region.id)}
                      style={{ top, left, maxWidth: width }}
                      className={`pointer-events-auto absolute px-1.5 py-0.5 rounded text-[11px] font-semibold leading-tight text-left shadow-md transition-colors ${
                        isSelected
                          ? 'bg-blue-600 text-white ring-2 ring-white z-20'
                          : 'bg-slate-900/90 text-white hover:bg-blue-600 z-10'
                      }`}
                    >
                      {region.translatedText}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {isScanning && (
              <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center">
                <div className="px-4 py-2.5 rounded-xl bg-white text-slate-900 text-sm font-semibold shadow-lg">
                  Extracting & translating text...
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Translated Items Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Translated Items</h3>
              {result?.summary && (
                <p className="text-xs text-slate-500 mt-0.5">{result.summary}</p>
              )}
            </div>
            {result && result.regions.length > 0 && (
              <button
                type="button"
                onClick={handleSaveAll}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 shrink-0"
              >
                {savedToast ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <BookmarkPlus className="w-3.5 h-3.5" />
                )}
                {savedToast ? 'Saved' : 'Save All'}
              </button>
            )}
          </div>

          {isScanning ? (
            <div className="divide-y divide-slate-100 p-4 space-y-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="pt-3 first:pt-0 space-y-2 animate-pulse">
                  <div className="h-3 w-1/2 bg-slate-200 rounded" />
                  <div className="h-5 w-3/4 bg-slate-200 rounded" />
                  <div className="h-3 w-1/3 bg-slate-100 rounded" />
                </div>
              ))}
            </div>
          ) : !result ? (
            <div className="p-6 text-center text-sm text-slate-500">
              Select a sample photo, upload a picture, or open your camera to translate menus, signs, and labels.
            </div>
          ) : result.regions.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              No legible text blocks detected in this image. Try closer framing.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
              {result.regions.map((region) => {
                const isSelected = region.id === selectedRegionId;
                return (
                  <div
                    key={region.id}
                    onClick={() => setSelectedRegionId(region.id)}
                    className={`p-4 cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="text-xs text-slate-500">{region.originalText}</div>
                        <div className="text-base font-semibold text-slate-900">
                          {region.translatedText}
                        </div>
                        {region.pronunciation && (
                          <div className="text-xs text-slate-500 italic">{region.pronunciation}</div>
                        )}
                        {region.contextNote && (
                          <div className="text-xs text-blue-700 pt-0.5">{region.contextNote}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void speakRegion(region);
                        }}
                        aria-label={`Speak ${region.translatedText}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-blue-600 shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
