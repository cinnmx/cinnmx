import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  Clapperboard,
  Download,
  Globe,
  Home,
  LayoutGrid,
  RotateCcw,
  Search,
  Server,
  Settings,
  Smartphone,
  Sparkles,
  Trash2,
  Tv,
} from 'lucide-react';
import { getDockItemLabel, getStrings } from '../data/i18n';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  ALL_MOBILE_DOCK_OPTIONS,
  DEFAULT_SETTINGS,
} from '../services/appSettings';
import { getAnonymizedServerOptions } from '../services/playbackEngine';
import type { AppSettings, MobileDockItemId, VideoQuality } from '../types/media';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onClearHistory: () => void;
  onClearDownloads: () => void;
  onExportBackup: () => void;
  onNotify: (msg: string) => void;
}

const QUALITY_LIST: VideoQuality[] = ['2160p', '1080p', '720p', '480p'];

const DOCK_ICONS: Record<MobileDockItemId, React.FC<{ className?: string }>> = {
  home: Home,
  series: Tv,
  movies: Clapperboard,
  anime: Sparkles,
  watchlist: Bookmark,
  downloads: Download,
  search: Search,
  settings: Settings,
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onClearHistory,
  onClearDownloads,
  onExportBackup,
  onNotify,
}) => {
  const lang = settings.language;
  const strings = getStrings(lang);
  const serverOptions = getAnonymizedServerOptions(lang);
  const { canInstallNative, isInstalled, isIOS, install } = usePWAInstall();
  const [pwaMessage, setPwaMessage] = useState<string | null>(null);

  const patch = (partial: Partial<AppSettings>) => {
    onUpdateSettings({ ...settings, ...partial });
    onNotify(strings.settings.savedToast);
  };

  const toggleDockItem = (id: MobileDockItemId) => {
    const exists = settings.mobileBarItems.includes(id);
    if (exists) {
      if (settings.mobileBarItems.length <= 2) return;
      patch({ mobileBarItems: settings.mobileBarItems.filter((item) => item !== id) });
    } else {
      if (settings.mobileBarItems.length >= 5) return;
      patch({ mobileBarItems: [...settings.mobileBarItems, id] });
    }
  };

  const moveDockItem = (id: MobileDockItemId, dir: -1 | 1) => {
    const idx = settings.mobileBarItems.indexOf(id);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= settings.mobileBarItems.length) return;
    const copy = [...settings.mobileBarItems];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    patch({ mobileBarItems: copy });
  };

  const handleInstallPWA = async () => {
    if (canInstallNative) {
      const outcome = await install();
      if (outcome === 'accepted') {
        setPwaMessage(strings.settings.pwaInstalled);
      }
    } else {
      setPwaMessage(strings.settings.pwaIOSHint);
    }
  };

  return (
    <div className="pt-24 sm:pt-28 pb-28 min-h-[82vh]">
      <div className="max-w-4xl mx-auto px-4 sm:px-8 space-y-8">
        {/* Heading */}
        <header className="pb-6 border-b border-white/[0.08]">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#f5f5f7]">
            {strings.settings.title}
          </h1>
          <p className="mt-2 text-[14.5px] sm:text-[15.5px] text-[#a1a1a6]">
            {strings.settings.subtitle}
          </p>
        </header>

        {/* 1. Language */}
        <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-4">
          <div className="flex items-start gap-3">
            <Globe className="w-5 h-5 text-[#0a84ff] mt-0.5 shrink-0" />
            <div>
              <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
                {strings.settings.languageSection}
              </h2>
              <p className="mt-0.5 text-[13px] text-[#86868b]">{strings.settings.languageDesc}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {(['ar', 'en'] as const).map((code) => {
              const active = settings.language === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => patch({ language: code })}
                  className={`h-12 px-4 rounded-xl border text-[14px] font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0a84ff]/15 border-[#0a84ff] text-[#f5f5f7]'
                      : 'bg-[#18181e] border-white/[0.07] text-[#a1a1a6] hover:text-[#f5f5f7]'
                  }`}
                >
                  <span>
                    {code === 'ar' ? strings.settings.arabicLabel : strings.settings.englishLabel}
                  </span>
                  {active && <Check className="w-4 h-4 text-[#0a84ff]" />}
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Anonymized Servers & Download Quality */}
        <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-5">
          <div className="flex items-start gap-3">
            <Server className="w-5 h-5 text-[#0a84ff] mt-0.5 shrink-0" />
            <div>
              <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
                {strings.settings.sourcesSection}
              </h2>
              <p className="mt-0.5 text-[13px] text-[#86868b]">{strings.settings.sourcesDesc}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="default-server-select"
                className="block text-[13px] font-medium text-[#c7c7cc] mb-2"
              >
                {strings.settings.defaultServer}
              </label>
              <select
                id="default-server-select"
                value={settings.preferredSourceIndex}
                onChange={(e) => patch({ preferredSourceIndex: Number(e.target.value) })}
                className="w-full h-11 px-3.5 rounded-xl bg-[#18181e] border border-white/[0.1] text-[13.5px] text-[#f5f5f7] outline-none focus:border-[#0a84ff] cursor-pointer"
              >
                {serverOptions.map((opt) => (
                  <option key={opt.index} value={opt.index} className="bg-[#121216] text-[#f5f5f7]">
                    {opt.label} · {opt.badge}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="default-quality-select"
                className="block text-[13px] font-medium text-[#c7c7cc] mb-2"
              >
                {strings.settings.defaultQuality}
              </label>
              <select
                id="default-quality-select"
                value={settings.preferredQuality}
                onChange={(e) => patch({ preferredQuality: e.target.value as VideoQuality })}
                className="w-full h-11 px-3.5 rounded-xl bg-[#18181e] border border-white/[0.1] text-[13.5px] text-[#f5f5f7] outline-none focus:border-[#0a84ff] cursor-pointer"
              >
                {QUALITY_LIST.map((q) => (
                  <option key={q} value={q} className="bg-[#121216] text-[#f5f5f7]">
                    {q}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 space-y-3 border-t border-white/[0.06]">
            <label className="flex items-center justify-between gap-4 cursor-pointer py-1">
              <div>
                <p className="text-[14px] font-medium text-[#f5f5f7]">
                  {strings.settings.autoPlayNext}
                </p>
                <p className="text-[12.5px] text-[#86868b]">{strings.settings.autoPlayNextDesc}</p>
              </div>
              <input
                type="checkbox"
                checked={settings.autoPlayNext}
                onChange={(e) => patch({ autoPlayNext: e.target.checked })}
                className="w-5 h-5 accent-[#0a84ff] rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer py-1">
              <div>
                <p className="text-[14px] font-medium text-[#f5f5f7]">
                  {strings.settings.saveProgress}
                </p>
                <p className="text-[12.5px] text-[#86868b]">{strings.settings.saveProgressDesc}</p>
              </div>
              <input
                type="checkbox"
                checked={settings.saveProgress}
                onChange={(e) => patch({ saveProgress: e.target.checked })}
                className="w-5 h-5 accent-[#0a84ff] rounded cursor-pointer"
              />
            </label>
          </div>
        </section>

        {/* 3. Mobile Bottom Bar Customization */}
        <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-5">
          <div className="flex items-start gap-3">
            <Smartphone className="w-5 h-5 text-[#0a84ff] mt-0.5 shrink-0" />
            <div>
              <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
                {strings.settings.mobileBarSection}
              </h2>
              <p className="mt-0.5 text-[13px] text-[#86868b]">{strings.settings.mobileBarDesc}</p>
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span className="text-[14px] font-medium text-[#f5f5f7]">
              {strings.settings.enableMobileBar}
            </span>
            <input
              type="checkbox"
              checked={settings.mobileBarEnabled}
              onChange={(e) => patch({ mobileBarEnabled: e.target.checked })}
              className="w-5 h-5 accent-[#0a84ff] rounded cursor-pointer"
            />
          </label>

          {settings.mobileBarEnabled && (
            <>
              <div>
                <p className="text-[13px] font-medium text-[#c7c7cc] mb-2">
                  {strings.settings.barStyle}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { id: 'labeled', label: strings.settings.barStyleLabeled },
                      { id: 'compact', label: strings.settings.barStyleCompact },
                    ] as const
                  ).map((st) => {
                    const active = settings.mobileBarStyle === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => patch({ mobileBarStyle: st.id })}
                        className={`h-11 px-3.5 rounded-xl border text-[13px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0a84ff]/15 border-[#0a84ff] text-[#f5f5f7]'
                            : 'bg-[#18181e] border-white/[0.07] text-[#a1a1a6] hover:text-[#f5f5f7]'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <p className="text-[13px] font-medium text-[#c7c7cc]">
                    {strings.settings.customizeButtons}
                  </p>
                  <span className="text-[12px] text-[#86868b] tabular-nums">
                    {settings.mobileBarItems.length} / 5
                  </span>
                </div>
                <p className="text-[12px] text-[#86868b] mb-3">{strings.settings.buttonsHint}</p>

                <div className="space-y-2">
                  {/* Active ordered items first, then inactive options */}
                  {[
                    ...settings.mobileBarItems,
                    ...ALL_MOBILE_DOCK_OPTIONS.filter(
                      (opt) => !settings.mobileBarItems.includes(opt)
                    ),
                  ].map((id) => {
                    const Icon = DOCK_ICONS[id];
                    const activeIdx = settings.mobileBarItems.indexOf(id);
                    const isEnabled = activeIdx >= 0;
                    const disableToggle =
                      (isEnabled && settings.mobileBarItems.length <= 2) ||
                      (!isEnabled && settings.mobileBarItems.length >= 5);

                    return (
                      <div
                        key={id}
                        className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 ${
                          isEnabled
                            ? 'bg-[#18181f] border-white/[0.12]'
                            : 'bg-[#141418] border-white/[0.05] opacity-70'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={disableToggle}
                          onClick={() => toggleDockItem(id)}
                          className="flex items-center gap-3 flex-1 text-right disabled:cursor-not-allowed cursor-pointer"
                        >
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                              isEnabled
                                ? 'bg-[#0a84ff] border-[#0a84ff] text-white'
                                : 'border-white/25'
                            }`}
                          >
                            {isEnabled && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <Icon className="w-4 h-4 text-[#d1d1d6] shrink-0" />
                          <span className="text-[13.5px] font-medium text-[#f5f5f7]">
                            {getDockItemLabel(id, lang)}
                          </span>
                        </button>

                        {isEnabled && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={activeIdx === 0}
                              onClick={() => moveDockItem(id, -1)}
                              aria-label="Move up"
                              className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] disabled:opacity-30 text-[#d1d1d6] flex items-center justify-center cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={activeIdx === settings.mobileBarItems.length - 1}
                              onClick={() => moveDockItem(id, 1)}
                              aria-label="Move down"
                              className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] disabled:opacity-30 text-[#d1d1d6] flex items-center justify-center cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Live preview strip */}
              <div className="pt-2">
                <p className="text-[12px] text-[#86868b] mb-2">{strings.settings.livePreview}</p>
                <div className="mx-auto max-w-sm rounded-2xl bg-[#1a1a21] border border-white/[0.1] px-2 py-1.5 flex items-center justify-around">
                  {settings.mobileBarItems.map((id, i) => {
                    const Icon = DOCK_ICONS[id];
                    return (
                      <div
                        key={id}
                        className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl ${
                          i === 0 ? 'bg-white/[0.1] text-[#f5f5f7]' : 'text-[#8e8e93]'
                        }`}
                      >
                        <Icon className={`w-4 h-4 ${i === 0 ? 'text-[#0a84ff]' : ''}`} />
                        {settings.mobileBarStyle === 'labeled' && (
                          <span className="text-[10px] font-medium">
                            {getDockItemLabel(id, lang)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </section>

        {/* 4. Grid & Card Appearance */}
        <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-4">
          <div className="flex items-start gap-3">
            <LayoutGrid className="w-5 h-5 text-[#0a84ff] mt-0.5 shrink-0" />
            <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
              {strings.settings.displaySection}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                { id: 'comfortable', label: strings.settings.densityComfortable },
                { id: 'compact', label: strings.settings.densityCompact },
              ] as const
            ).map((opt) => {
              const active = settings.cardDensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patch({ cardDensity: opt.id })}
                  className={`h-11 px-3.5 rounded-xl border text-[13px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0a84ff]/15 border-[#0a84ff] text-[#f5f5f7]'
                      : 'bg-[#18181e] border-white/[0.07] text-[#a1a1a6] hover:text-[#f5f5f7]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <label className="flex items-center justify-between gap-4 cursor-pointer pt-1">
            <span className="text-[14px] font-medium text-[#f5f5f7]">
              {strings.settings.showRatings}
            </span>
            <input
              type="checkbox"
              checked={settings.showRatings}
              onChange={(e) => patch({ showRatings: e.target.checked })}
              className="w-5 h-5 accent-[#0a84ff] rounded cursor-pointer"
            />
          </label>
        </section>

        {/* 5. PWA App Installation */}
        <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
                {strings.settings.pwaSection}
              </h2>
              <p className="mt-1 text-[13px] text-[#86868b]">
                {isInstalled ? strings.settings.pwaInstalled : strings.settings.pwaReady}
              </p>
            </div>
            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallPWA}
                className="h-10 px-5 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{strings.settings.pwaInstallBtn}</span>
              </button>
            )}
          </div>
          {(pwaMessage || (!isInstalled && isIOS)) && (
            <p className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[12.5px] text-[#d1d1d6]">
              {pwaMessage || strings.settings.pwaIOSHint}
            </p>
          )}
        </section>

        {/* 6. Library & Data Management */}
        <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-4">
          <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
            {strings.settings.dataSection}
          </h2>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onExportBackup}
              className="h-10 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-[#f5f5f7] text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{strings.settings.exportBackup}</span>
            </button>

            <button
              type="button"
              onClick={onClearHistory}
              className="h-10 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[#d1d1d6] text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{strings.settings.clearHistory}</span>
            </button>

            <button
              type="button"
              onClick={onClearDownloads}
              className="h-10 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[#d1d1d6] text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{strings.settings.clearDownloads}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onUpdateSettings(DEFAULT_SETTINGS);
                onNotify(strings.settings.savedToast);
              }}
              className="h-10 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[#d1d1d6] text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{strings.settings.resetSettings}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
