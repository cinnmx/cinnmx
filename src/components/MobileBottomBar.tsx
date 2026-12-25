import React from 'react';
import {
  Bookmark,
  Clapperboard,
  Download,
  Home,
  Search,
  Settings,
  Sparkles,
  Tv,
} from 'lucide-react';
import { getDockItemLabel } from '../data/i18n';
import type { AppLanguage, MobileDockItemId, NavSection } from '../types/media';

interface MobileBottomBarProps {
  items: MobileDockItemId[];
  styleMode: 'labeled' | 'compact';
  activeSection: NavSection;
  lang: AppLanguage;
  activeDownloadsCount?: number;
  onNavigate: (section: NavSection) => void;
  onOpenSearch: () => void;
}

const ICONS: Record<MobileDockItemId, React.FC<{ className?: string; strokeWidth?: number }>> = {
  home: Home,
  series: Tv,
  movies: Clapperboard,
  anime: Sparkles,
  watchlist: Bookmark,
  downloads: Download,
  search: Search,
  settings: Settings,
};

export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  items,
  styleMode,
  activeSection,
  lang,
  activeDownloadsCount = 0,
  onNavigate,
  onOpenSearch,
}) => {
  if (items.length === 0) return null;

  return (
    <nav
      aria-label={lang === 'en' ? 'Mobile Bottom Navigation' : 'شريط التنقل السفلي'}
      className="fixed bottom-0 inset-x-0 z-40 md:hidden px-2.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-1.5 pointer-events-none"
    >
      <div className="pointer-events-auto mx-auto max-w-md rounded-2xl bg-[#0c1320]/92 backdrop-blur-xl ring-1 ring-[#bae6fd]/[0.14] shadow-[0_12px_36px_rgba(2,6,23,0.72)] px-1.5 py-1 flex items-center justify-around gap-1">
        {items.map((id) => {
          const Icon = ICONS[id] ?? Home;
          const label = getDockItemLabel(id, lang);
          const isActive = id !== 'search' && activeSection === id;

          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'search') {
                  onOpenSearch();
                } else {
                  onNavigate(id);
                }
              }}
              aria-current={isActive ? 'page' : undefined}
              aria-label={label}
              className={`relative flex-1 min-w-[44px] min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 px-1 transition-all duration-150 active:scale-95 cursor-pointer ${
                isActive
                  ? 'bg-[#38bdf8]/16 text-[#f0f7ff]'
                  : 'text-[#8ba3bc] hover:text-[#f0f7ff]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 w-6 h-[2.5px] rounded-full bg-[#38bdf8]"
                />
              )}

              <div className="relative">
                <Icon
                  className={`w-[19px] h-[19px] ${isActive ? 'text-[#7dd3fc]' : ''}`}
                  strokeWidth={isActive ? 2.2 : 1.8}
                />
                {id === 'downloads' && activeDownloadsCount > 0 && (
                  <span className="absolute -top-1.5 -end-2 min-w-[16px] h-4 px-1 rounded-full bg-[#38bdf8] text-[#06090f] text-[9.5px] font-bold flex items-center justify-center tabular-nums">
                    {activeDownloadsCount}
                  </span>
                )}
              </div>

              {styleMode === 'labeled' && (
                <span className="text-[10.5px] font-medium leading-none truncate max-w-full">
                  {label}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
