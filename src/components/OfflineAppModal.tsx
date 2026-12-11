import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Smartphone,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { OFFLINE_PACKS_META, OFFLINE_PHRASEBOOK } from '../data/offlinePacks';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface OfflineAppModalProps {
  open: boolean;
  onClose: () => void;
  simulatedOffline: boolean;
  onToggleSimulatedOffline: () => void;
  browserOnline: boolean;
  downloadedPacks: string[];
  onTogglePack: (code: string) => void;
}

export const OfflineAppModal: React.FC<OfflineAppModalProps> = ({
  open,
  onClose,
  simulatedOffline,
  onToggleSimulatedOffline,
  browserOnline,
  downloadedPacks,
  onTogglePack,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [selectedPhraseLang, setSelectedPhraseLang] = useState(
    downloadedPacks[0] || 'ja'
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [copiedApkCmd, setCopiedApkCmd] = useState(false);

  const categories = useMemo(
    () => ['All', 'Greetings', 'Transit', 'Dining', 'Lodging', 'Shopping', 'Emergency'],
    []
  );

  const visiblePhrases = useMemo(() => {
    return OFFLINE_PHRASEBOOK.filter(
      (p) => selectedCategory === 'All' || p.category === selectedCategory
    );
  }, [selectedCategory]);

  if (!open) return null;

  const manifestUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/manifest.webmanifest`
      : 'https://your-app-url/manifest.webmanifest';
  const bubblewrapCmd = `npx @bubblewrap/cli init --manifest="${manifestUrl}" && npx @bubblewrap/cli build`;

  const speakPhrase = (text: string, lang: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    window.speechSynthesis.speak(utter);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-app-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="offline-app-title" className="text-lg font-bold text-slate-900">
              Offline Mode, Phrase Packs & Mobile App
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Download destination language packs and install Parlance as a standalone mobile app.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close offline and app settings"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Connectivity & Offline Mode Toggle */}
          <section className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  simulatedOffline || !browserOnline
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {simulatedOffline || !browserOnline ? (
                  <WifiOff className="w-5 h-5" />
                ) : (
                  <Wifi className="w-5 h-5" />
                )}
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {!browserOnline
                    ? 'Device Offline (Automatic)'
                    : simulatedOffline
                    ? 'Offline Mode Enabled'
                    : 'Online Mode Active'}
                </div>
                <div className="text-xs text-slate-500">
                  {downloadedPacks.length} offline packs cached · Service Worker ready
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleSimulatedOffline}
              aria-pressed={simulatedOffline}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                simulatedOffline
                  ? 'bg-amber-600 hover:bg-amber-700 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              {simulatedOffline ? 'Switch Back Online' : 'Enable Offline Mode'}
            </button>
          </section>

          {/* Install as App (Android WebAPK / iOS / Bubblewrap APK) */}
          <section className="p-5 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-blue-600" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Install Mobile App (Android & iOS)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Runs standalone with offline service worker caching and home screen launch.
                  </p>
                </div>
              </div>

              {isInstalled ? (
                <span className="text-xs font-semibold text-emerald-700">
                  Installed on Device
                </span>
              ) : isInstallable ? (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Install App
                </button>
              ) : null}
            </div>

            <div className="text-xs text-slate-600 space-y-2 pt-1">
              <p>
                <strong>Android (Direct Install / WebAPK):</strong> Open this URL in Chrome on Android and tap{' '}
                <em>Install app</em> (or the <strong>Install App</strong> button when prompted) to install Parlance as a standalone Android app.
              </p>
              {isIOS && (
                <p>
                  <strong>iPhone / iPad:</strong> Tap Safari’s <strong>Share</strong> icon, then choose{' '}
                  <strong>Add to Home Screen</strong>.
                </p>
              )}
              <div className="pt-1">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-semibold text-slate-700">
                    Build Sideloadable Android .APK (Trusted Web Activity):
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(bubblewrapCmd);
                      setCopiedApkCmd(true);
                      window.setTimeout(() => setCopiedApkCmd(false), 1800);
                    }}
                    className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                  >
                    {copiedApkCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedApkCmd ? 'Copied command' : 'Copy command'}
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 font-mono-tabular text-[11px] overflow-x-auto">
                  {bubblewrapCmd}
                </pre>
              </div>
            </div>
          </section>

          {/* Offline Language Packs */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Offline Destination Packs
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {OFFLINE_PACKS_META.map((pack) => {
                const downloaded = downloadedPacks.includes(pack.code);
                return (
                  <div
                    key={pack.code}
                    className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {pack.name} · {pack.nativeName}
                      </div>
                      <div className="text-xs text-slate-500 font-mono-tabular">
                        {pack.phraseCount} phrases · {pack.sizeLabel}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onTogglePack(pack.code);
                        if (!downloaded) setSelectedPhraseLang(pack.code);
                      }}
                      aria-label={
                        downloaded
                          ? `Remove ${pack.name} offline pack`
                          : `Download ${pack.name} offline pack`
                      }
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors ${
                        downloaded
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {downloaded ? (
                        <>
                          <Trash2 className="w-3.5 h-3.5" />
                          Cached
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          Download
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Cached Offline Phrasebook */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Offline Survival Phrasebook
              </h3>
              <select
                aria-label="Phrasebook language"
                value={selectedPhraseLang}
                onChange={(e) => setSelectedPhraseLang(e.target.value)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900"
              >
                {OFFLINE_PACKS_META.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name} ({p.nativeName})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
              {visiblePhrases.map((phrase) => {
                const tr = phrase.translations[selectedPhraseLang];
                if (!tr) return null;
                return (
                  <div
                    key={phrase.id}
                    className="p-3.5 flex items-center justify-between gap-3 bg-white"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">
                        {phrase.category} · {phrase.en}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5">
                        {tr.text}
                      </div>
                      <div className="text-xs text-slate-500 italic">{tr.phonetic}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakPhrase(tr.text, selectedPhraseLang)}
                      aria-label={`Speak ${phrase.en}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:text-blue-600 shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
