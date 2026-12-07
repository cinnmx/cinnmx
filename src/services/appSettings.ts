import type { AppLanguage, AppSettings, MobileDockItemId } from '../types/media';

const SETTINGS_KEY = 'cinema_plus_settings_v2';

export const DEFAULT_MOBILE_DOCK_ITEMS: MobileDockItemId[] = [
  'home',
  'series',
  'movies',
  'watchlist',
  'settings',
];

export const ALL_MOBILE_DOCK_OPTIONS: MobileDockItemId[] = [
  'home',
  'series',
  'movies',
  'anime',
  'watchlist',
  'downloads',
  'search',
  'settings',
];

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'ar',
  preferredSourceIndex: -1,
  preferredQuality: '1080p',
  preferredSubtitleLang: 'ar',
  sourcePriority: 'balanced',
  wifiOnlyDownloads: false,
  autoPlayNext: true,
  saveProgress: true,
  mobileBarEnabled: true,
  mobileBarStyle: 'labeled',
  mobileBarItems: DEFAULT_MOBILE_DOCK_ITEMS,
  cardDensity: 'comfortable',
  showRatings: true,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const validDock = Array.isArray(parsed.mobileBarItems)
      ? parsed.mobileBarItems.filter((id): id is MobileDockItemId =>
          ALL_MOBILE_DOCK_OPTIONS.includes(id as MobileDockItemId)
        )
      : DEFAULT_MOBILE_DOCK_ITEMS;

    return {
      language: parsed.language === 'en' ? 'en' : 'ar',
      preferredSourceIndex:
        typeof parsed.preferredSourceIndex === 'number' ? parsed.preferredSourceIndex : -1,
      preferredQuality:
        parsed.preferredQuality &&
        ['2160p', '1080p', '720p', '480p'].includes(parsed.preferredQuality)
          ? parsed.preferredQuality
          : '1080p',
      preferredSubtitleLang:
        parsed.preferredSubtitleLang === 'en' || parsed.preferredSubtitleLang === 'off'
          ? parsed.preferredSubtitleLang
          : 'ar',
      sourcePriority:
        parsed.sourcePriority === 'arabic' || parsed.sourcePriority === 'global'
          ? parsed.sourcePriority
          : 'balanced',
      wifiOnlyDownloads:
        parsed.wifiOnlyDownloads !== undefined ? Boolean(parsed.wifiOnlyDownloads) : false,
      autoPlayNext: parsed.autoPlayNext !== undefined ? Boolean(parsed.autoPlayNext) : true,
      saveProgress: parsed.saveProgress !== undefined ? Boolean(parsed.saveProgress) : true,
      mobileBarEnabled:
        parsed.mobileBarEnabled !== undefined ? Boolean(parsed.mobileBarEnabled) : true,
      mobileBarStyle: parsed.mobileBarStyle === 'compact' ? 'compact' : 'labeled',
      mobileBarItems:
        validDock.length >= 2 ? validDock.slice(0, 5) : DEFAULT_MOBILE_DOCK_ITEMS,
      cardDensity: parsed.cardDensity === 'compact' ? 'compact' : 'comfortable',
      showRatings: parsed.showRatings !== undefined ? Boolean(parsed.showRatings) : true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function applyDocumentLocale(lang: AppLanguage): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.lang = lang === 'en' ? 'en' : 'ar';
  html.dir = lang === 'en' ? 'ltr' : 'rtl';
}
