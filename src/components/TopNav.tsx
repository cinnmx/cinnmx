import React, { useEffect, useState } from 'react';
import { Menu, Search, Settings, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { getStrings } from '../data/i18n';
import type { AppLanguage, NavSection } from '../types/media';

interface TopNavProps {
  activeSection: NavSection;
  lang: AppLanguage;
  onNavigate: (section: NavSection) => void;
  onOpenSearch: () => void;
  watchlistCount: number;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeSection,
  lang,
  onNavigate,
  onOpenSearch,
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const strings = getStrings(lang);

  const navItems: Array<{ id: NavSection; label: string }> = [
    { id: 'home', label: strings.nav.home },
    { id: 'series', label: strings.nav.series },
    { id: 'movies', label: strings.nav.movies },
    { id: 'anime', label: strings.nav.anime },
    { id: 'watchlist', label: strings.nav.watchlist },
    { id: 'downloads', label: strings.nav.downloads },
    { id: 'settings', label: strings.nav.settings },
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavClick = (section: NavSection) => {
    setMobileMenuOpen(false);
    onNavigate(section);
  };

  const isElevated = scrolled || mobileMenuOpen || activeSection !== 'home';

  return (
    <header className="fixed top-0 inset-x-0 z-40 pointer-events-none">
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#08080a]/75 via-[#08080a]/25 to-transparent transition-opacity duration-500 ${
          isElevated ? 'opacity-0' : 'opacity-100'
        }`}
      />

      <div
        className={`relative mx-auto transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isElevated
            ? 'max-w-[1380px] px-3 sm:px-6 pt-2 sm:pt-3'
            : 'max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-1 sm:pt-2'
        }`}
      >
        <div
          className={`pointer-events-auto h-13 sm:h-14 flex items-center justify-between gap-6 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isElevated
              ? 'px-4 sm:px-6 rounded-2xl apple-glass-soft ring-1 ring-white/[0.08]'
              : 'px-1 sm:px-2 rounded-2xl bg-transparent ring-1 ring-transparent'
          }`}
        >
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="text-xl sm:text-[21px] font-bold tracking-tight text-[#f5f5f7] hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            aria-label={`${strings.brandName}+ ${strings.nav.home}`}
          >
            {strings.brandName}
            <span className="text-[#0a84ff] font-bold">+</span>
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label={lang === 'en' ? 'Primary Navigation' : 'التنقل الرئيسي'}
            className="hidden md:flex items-center gap-5 lg:gap-7 text-[13.5px] font-medium"
          >
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group relative py-2 transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive ? 'text-[#f5f5f7]' : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
                  }`}
                >
                  <span>{item.label}</span>

                  {!isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-1 bottom-0.5 h-[1.5px] rounded-full bg-white/30 scale-x-0 group-hover:scale-x-100 transition-transform duration-200 origin-center"
                    />
                  )}

                  {isActive && (
                    <motion.span
                      layoutId="topnav-active-underline"
                      transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                      aria-hidden="true"
                      className="absolute inset-x-0.5 bottom-0.5 h-[2px] rounded-full bg-[#f5f5f7]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action (Search + compact mobile controls) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              className="h-9 px-3.5 sm:px-4 rounded-full apple-glass-button text-[13px] font-medium text-[#f5f5f7] flex items-center gap-2 transition-all duration-200 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={strings.nav.search}
            >
              <Search className="w-3.5 h-3.5 text-[#f5f5f7]/85" strokeWidth={2} />
              <span className="hidden sm:inline">{strings.nav.search}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('settings')}
              className="md:hidden w-9 h-9 rounded-full apple-glass-button flex items-center justify-center text-[#f5f5f7] transition-transform active:scale-95 cursor-pointer"
              aria-label={strings.nav.settings}
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden w-9 h-9 rounded-full apple-glass-button flex items-center justify-center text-[#f5f5f7] transition-transform active:scale-95 cursor-pointer"
              aria-label={mobileMenuOpen ? strings.detail.close : 'Menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Soft floating mobile navigation drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.nav
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              aria-label={lang === 'en' ? 'Mobile Menu' : 'قائمة الجوال'}
              className="pointer-events-auto md:hidden mt-2 rounded-2xl apple-glass-soft ring-1 ring-white/[0.08] p-2 flex flex-col gap-0.5"
            >
              {navItems.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full text-start px-3.5 py-2.5 rounded-xl text-[14.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-white/[0.1] text-[#f5f5f7]'
                        : 'text-[#a1a1a6] hover:bg-white/[0.05] hover:text-[#f5f5f7]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </motion.nav>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
};
