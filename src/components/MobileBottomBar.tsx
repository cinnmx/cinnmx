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
  onNavigate,
  onOpenSearch,
}) => {
  if (items.length === 0) return null;

  return (
    <nav
      aria-label={lang === 'en' ? 'Mobile Bottom Navigation' : 'شريط التنقل السفلي'}
      className="fixed bottom-0 inset-x-0 z-40 md:hidden px-2.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-1.5 pointer-events-none"
    >
      <div className="pointer-events-auto mx-auto max-w-md rounded-2xl apple-glass-soft ring-1 ring-white/[0.1] px-1.5 py-1 flex items-center justify-around gap-1">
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
              className={`flex-1 min-w-[44px] min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 px-1 transition-all duration-150 active:scale-95 cursor-pointer ${
                isActive
                  ? 'bg-white/[0.13] text-[#f5f5f7]'
                  : 'text-[#8e8e93] hover:text-[#f5f5f7]'
              }`}
            >
              <Icon
                className={`w-[19px] h-[19px] ${isActive ? 'text-[#0a84ff]' : ''}`}
                strokeWidth={isActive ? 2.2 : 1.8}
              />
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
