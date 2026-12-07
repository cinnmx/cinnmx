import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Captions,
  Check,
  Clapperboard,
  Database,
  Download,
  Globe,
  HardDrive,
  Home,
  LayoutGrid,
  Palette,
  RotateCcw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Tv,
  Upload,
  Wifi,
} from 'lucide-react';
import { getDockItemLabel, getStrings } from '../data/i18n';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  ALL_MOBILE_DOCK_OPTIONS,
  DEFAULT_SETTINGS,
} from '../services/appSettings';
import { getDeviceStorageInfo } from '../services/offlineLibrary';
import { getAnonymizedServerOptions } from '../services/playbackEngine';
import type {
  AppLanguage,
  AppSettings,
  MobileDockItemId,
  VideoQuality,
} from '../types/media';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onClearHistory: () => void;
  onClearDownloads: () => void;
  onExportBackup: () => void;
  onImportBackup: (data: unknown) => boolean;
  onNotify: (msg: string) => void;
}

type SettingsTabId = 'general' | 'player' | 'downloads' | 'appearance' | 'data';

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

function formatQuotaBytes(bytes: number, lang: AppLanguage): string {
  if (!bytes || bytes <= 0) return lang === 'en' ? '0 MB' : '0 م.ب';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return lang === 'en' ? `${gb.toFixed(2)} GB` : `${gb.toFixed(2)} ج.ب`;
  const mb = bytes / (1024 * 1024);
  return lang === 'en' ? `${Math.round(mb)} MB` : `${Math.round(mb)} م.ب`;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onClearHistory,
  onClearDownloads,
  onExportBackup,
  onImportBackup,
  onNotify,
}) => {
  const lang = settings.language;
  const strings = getStrings(lang);
  const serverOptions = getAnonymizedServerOptions(lang);
  const { canInstallNative, isInstalled, isIOS, install } = usePWAInstall();

  const [activeTab, setActiveTab] = useState<SettingsTabId>('general');
  const [pwaMessage, setPwaMessage] = useState<string | null>(null);
  const [storageInfo, setStorageInfo] = useState<{
    usageBytes: number;
    quotaBytes: number;
    persisted: boolean;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let mounted = true;
    getDeviceStorageInfo().then((info) => {
      if (mounted) setStorageInfo(info);
    });
    return () => {
      mounted = false;
    };
  }, [activeTab]);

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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const ok = onImportBackup(parsed);
      onNotify(ok ? strings.settings.importSuccess : strings.settings.importFailed);
    } catch {
      onNotify(strings.settings.importFailed);
    }
  };

  const tabs: Array<{
    id: SettingsTabId;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'general', label: strings.settings.tabGeneral, icon: Globe },
    { id: 'player', label: strings.settings.tabPlayer, icon: Server },
    { id: 'downloads', label: strings.settings.tabDownloads, icon: HardDrive },
    { id: 'appearance', label: strings.settings.tabAppearance, icon: Palette },
    { id: 'data', label: strings.settings.tabData, icon: Database },
  ];

  const usedPct =
    storageInfo && storageInfo.quotaBytes > 0
      ? Math.min(100, Math.max(2, Math.round((storageInfo.usageBytes / storageInfo.quotaBytes) * 100)))
      : 0;

  return (
    <div className="pt-24 sm:pt-28 pb-28 min-h-[84vh]">
      <div className="max-w-5xl mx-auto px-4 sm:px-8 space-y-6">
        {/* SaaS Page Heading */}
        <header className="pb-5 border-b border-white/[0.08]">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#f5f5f7]">
            {strings.settings.title}
          </h1>
          <p className="mt-2 text-[14.5px] sm:text-[15px] text-[#a1a1a6]">
            {strings.settings.subtitle}
          </p>
        </header>

        {/* Mobile Horizontal Tabs */}
        <div className="md:hidden -mx-4 px-4 overflow-x-auto scrollbar-none border-b border-white/[0.08]">
          <div className="flex items-center gap-1 min-w-max">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative min-h-[44px] px-3.5 py-2 text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                    active ? 'text-[#f5f5f7]' : 'text-[#86868b] hover:text-[#d1d1d6]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-[#0a84ff]' : ''}`} />
                  <span>{tab.label}</span>
                  {active && (
                    <span className="absolute bottom-0 inset-x-2 h-[2.5px] rounded-full bg-[#0a84ff]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* SaaS 2-Column Workspace */}
        <div className="grid grid-cols-1 md:grid-cols-[230px_1fr] gap-6 items-start">
          {/* Desktop Left Rail */}
          <aside className="hidden md:flex flex-col gap-1 p-2 rounded-2xl bg-[#101014] border border-white/[0.08] sticky top-24">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl text-[13.5px] font-medium flex items-center gap-3 text-start transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0a84ff]/15 text-[#f5f5f7] border border-[#0a84ff]/35'
                      : 'text-[#a1a1a6] hover:bg-white/[0.05] hover:text-[#f5f5f7] border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#0a84ff]' : ''}`} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </aside>

          {/* Active Tab Workspace */}
          <div className="space-y-5 min-w-0">
            {activeTab === 'general' && (
              <>
                <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-4">
                  <div className="flex items-start gap-3">
                    <Globe className="w-5 h-5 text-[#0a84ff] mt-0.5 shrink-0" />
                    <div>
                      <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
                        {strings.settings.languageSection}
                      </h2>
                      <p className="mt-0.5 text-[13px] text-[#86868b]">
                        {strings.settings.languageDesc}
                      </p>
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
                            {code === 'ar'
                              ? strings.settings.arabicLabel
                              : strings.settings.englishLabel}
                          </span>
                          {active && <Check className="w-4 h-4 text-[#0a84ff]" />}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-4">
                  <div>
                    <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
                      {strings.settings.sourcePriority}
                    </h2>
                    <p className="mt-0.5 text-[13px] text-[#86868b]">
                      {strings.settings.sourcesDesc}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        { id: 'balanced', label: strings.settings.priorityBalanced },
                        { id: 'arabic', label: strings.settings.priorityArabic },
                        { id: 'global', label: strings.settings.priorityGlobal },
                      ] as const
                    ).map((opt) => {
                      const active = settings.sourcePriority === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patch({ sourcePriority: opt.id })}
                          className={`min-h-[46px] px-3.5 rounded-xl border text-[13px] font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0a84ff]/15 border-[#0a84ff] text-[#f5f5f7]'
                              : 'bg-[#18181e] border-white/[0.07] text-[#a1a1a6] hover:text-[#f5f5f7]'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          {active && <Check className="w-4 h-4 text-[#0a84ff] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {activeTab === 'player' && (
              <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-5">
                <div className="flex items-start gap-3">
                  <Server className="w-5 h-5 text-[#0a84ff] mt-0.5 shrink-0" />
                  <div>
                    <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
                      {strings.settings.sourcesSection}
                    </h2>
                    <p className="mt-0.5 text-[13px] text-[#86868b]">
                      {strings.settings.sourcesDesc}
                    </p>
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
                        <option
                          key={opt.index}
                          value={opt.index}
                          className="bg-[#121216] text-[#f5f5f7]"
                        >
                          {opt.label} · {opt.badge}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="default-subtitles-select"
                      className="flex items-center gap-1.5 text-[13px] font-medium text-[#c7c7cc] mb-2"
                    >
                      <Captions className="w-4 h-4 text-[#0a84ff]" />
                      <span>{strings.settings.defaultSubtitles}</span>
                    </label>
                    <select
                      id="default-subtitles-select"
                      value={settings.preferredSubtitleLang}
                      onChange={(e) =>
                        patch({
                          preferredSubtitleLang: e.target.value as 'ar' | 'en' | 'off',
                        })
                      }
                      className="w-full h-11 px-3.5 rounded-xl bg-[#18181e] border border-white/[0.1] text-[13.5px] text-[#f5f5f7] outline-none focus:border-[#0a84ff] cursor-pointer"
                    >
                      <option value="ar" className="bg-[#121216] text-[#f5f5f7]">
                        {strings.settings.subtitlesAr}
                      </option>
                      <option value="en" className="bg-[#121216] text-[#f5f5f7]">
                        {strings.settings.subtitlesEn}
                      </option>
                      <option value="off" className="bg-[#121216] text-[#f5f5f7]">
                        {strings.settings.subtitlesOff}
                      </option>
                    </select>
                  </div>
                </div>

                <div className="pt-3 space-y-3 border-t border-white/[0.06]">
                  <label className="flex items-center justify-between gap-4 cursor-pointer py-1">
                    <div>
                      <p className="text-[14px] font-medium text-[#f5f5f7]">
                        {strings.settings.autoPlayNext}
                      </p>
                      <p className="text-[12.5px] text-[#86868b]">
                        {strings.settings.autoPlayNextDesc}
                      </p>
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
                      <p className="text-[12.5px] text-[#86868b]">
                        {strings.settings.saveProgressDesc}
                      </p>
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
            )}

            {activeTab === 'downloads' && (
              <>
                <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-start gap-3">
                      <HardDrive className="w-5 h-5 text-[#0a84ff] mt-0.5 shrink-0" />
                      <div>
                        <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
                          {strings.settings.storageSection}
                        </h2>
                        <p className="mt-0.5 text-[12.5px] text-[#86868b] flex items-center gap-1.5">
                          <ShieldCheck
                            className={`w-3.5 h-3.5 ${
                              storageInfo?.persisted ? 'text-[#30d158]' : 'text-[#ffd60a]'
                            }`}
                          />
                          <span>
                            {storageInfo?.persisted
                              ? strings.settings.storagePersisted
                              : strings.settings.storageTransient}
                          </span>
                        </p>
                      </div>
                    </div>

                    {storageInfo && (
                      <span className="text-[13px] font-semibold text-[#f5f5f7] tabular-nums">
                        {formatQuotaBytes(storageInfo.usageBytes, lang)} /{' '}
                        {formatQuotaBytes(storageInfo.quotaBytes, lang)}
                      </span>
                    )}
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0a84ff] transition-all duration-300"
                      style={{ width: `${usedPct}%` }}
                    />
                  </div>
                </section>

                <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-5">
                  <div>
                    <label
                      htmlFor="default-quality-select"
                      className="block text-[13.5px] font-medium text-[#f5f5f7] mb-2"
                    >
                      {strings.settings.defaultQuality}
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {QUALITY_LIST.map((q) => {
                        const active = settings.preferredQuality === q;
                        return (
                          <button
                            key={q}
                            type="button"
                            onClick={() => patch({ preferredQuality: q })}
                            className={`h-11 rounded-xl border text-[13.5px] font-semibold tabular-nums transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#0a84ff]/15 border-[#0a84ff] text-[#f5f5f7]'
                                : 'bg-[#18181e] border-white/[0.07] text-[#a1a1a6] hover:text-[#f5f5f7]'
                            }`}
                          >
                            {q}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-4 cursor-pointer pt-2 border-t border-white/[0.06]">
                    <div className="flex items-start gap-3">
                      <Wifi className="w-4 h-4 text-[#0a84ff] mt-1 shrink-0" />
                      <div>
                        <p className="text-[14px] font-medium text-[#f5f5f7]">
                          {strings.settings.wifiOnlyDownloads}
                        </p>
                        <p className="text-[12.5px] text-[#86868b]">
                          {strings.settings.wifiOnlyDesc}
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.wifiOnlyDownloads}
                      onChange={(e) => patch({ wifiOnlyDownloads: e.target.checked })}
                      className="w-5 h-5 accent-[#0a84ff] rounded cursor-pointer"
                    />
                  </label>
                </section>
              </>
            )}

            {activeTab === 'appearance' && (
              <>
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

                <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-5">
                  <div className="flex items-start gap-3">
                    <Smartphone className="w-5 h-5 text-[#0a84ff] mt-0.5 shrink-0" />
                    <div>
                      <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
                        {strings.settings.mobileBarSection}
                      </h2>
                      <p className="mt-0.5 text-[13px] text-[#86868b]">
                        {strings.settings.mobileBarDesc}
                      </p>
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
                        <p className="text-[12px] text-[#86868b] mb-3">
                          {strings.settings.buttonsHint}
                        </p>

                        <div className="space-y-2">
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
                                  className="flex items-center gap-3 flex-1 text-start disabled:cursor-not-allowed cursor-pointer"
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

                      <div className="pt-2">
                        <p className="text-[12px] text-[#86868b] mb-2">
                          {strings.settings.livePreview}
                        </p>
                        <div className="mx-auto max-w-sm rounded-2xl bg-[#101014] border border-white/[0.1] px-2 py-1.5 flex items-center justify-around">
                          {settings.mobileBarItems.map((id, i) => {
                            const Icon = DOCK_ICONS[id];
                            return (
                              <div
                                key={id}
                                className={`relative flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-xl ${
                                  i === 0 ? 'bg-[#0a84ff]/15 text-[#f5f5f7]' : 'text-[#8e8e93]'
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
              </>
            )}

            {activeTab === 'data' && (
              <>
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

                <section className="p-5 sm:p-6 rounded-2xl bg-[#121216] border border-white/[0.08] space-y-4">
                  <h2 className="text-[17px] font-semibold text-[#f5f5f7]">
                    {strings.settings.dataSection}
                  </h2>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={onExportBackup}
                      className="h-10 px-4 rounded-xl bg-[#0a84ff]/15 hover:bg-[#0a84ff]/25 border border-[#0a84ff]/35 text-[#f5f5f7] text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#0a84ff]" />
                      <span>{strings.settings.exportBackup}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-10 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-[#f5f5f7] text-[13px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>{strings.settings.importBackup}</span>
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
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
