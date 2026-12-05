import React, { useEffect, useState } from 'react';
import { Menu, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { NavSection } from '../types/media';

interface TopNavProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpenSearch: () => void;
  watchlistCount: number;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: 'home', label: 'الرئيسية' },
  { id: 'series', label: 'المسلسلات' },
  { id: 'movies', label: 'الأفلام' },
  { id: 'anime', label: 'الأنمي' },
  { id: 'watchlist', label: 'قائمتي' },
];

export const TopNav: React.FC<TopNavProps> = ({
  activeSection,
  onNavigate,
  onOpenSearch,
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
      {/* Ultra-soft top ambient gradient when resting at top of Hero */}
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#08080a]/75 via-[#08080a]/25 to-transparent transition-opacity duration-500 ${
          isElevated ? 'opacity-0' : 'opacity-100'
        }`}
      />

      <div
        className={`relative mx-auto transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isElevated
            ? 'max-w-[1380px] px-3 sm:px-6 pt-2.5 sm:pt-3.5'
            : 'max-w-[1440px] px-4 sm:px-8 lg:px-12 pt-1 sm:pt-2'
        }`}
      >
        <div
          className={`pointer-events-auto h-13 sm:h-14 flex items-center justify-between gap-8 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isElevated
              ? 'px-4 sm:px-6 rounded-2xl apple-glass-soft ring-1 ring-white/[0.08]'
              : 'px-1 sm:px-2 rounded-2xl bg-transparent ring-1 ring-transparent'
          }`}
        >
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="text-xl sm:text-[21px] font-bold tracking-tight text-[#f5f5f7] hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="سينما+ الصفحة الرئيسية"
          >
            سينما<span className="text-[#0a84ff] font-bold">+</span>
          </button>

          {/* Zone 2: Clean single-line text navigation links with silky gliding indicator */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-6 lg:gap-8 text-[14px] font-medium"
          >
            {NAV_ITEMS.map((item) => {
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

                  {/* Subtle hover underline for inactive links */}
                  {!isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-1 bottom-0.5 h-[1.5px] rounded-full bg-white/30 scale-x-0 group-hover:scale-x-100 transition-transform duration-200 origin-center"
                    />
                  )}

                  {/* Silky spring-animated active underline */}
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

          {/* Zone 3: Single primary action (Search trigger + mobile menu icon) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              className="h-9 px-3.5 sm:px-4 rounded-full apple-glass-button text-[13px] font-medium text-[#f5f5f7] flex items-center gap-2 transition-all duration-200 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="البحث عن فيلم أو مسلسل"
            >
              <Search className="w-3.5 h-3.5 text-[#f5f5f7]/85" strokeWidth={2} />
              <span className="hidden sm:inline">بحث</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden w-9 h-9 rounded-full apple-glass-button flex items-center justify-center text-[#f5f5f7] transition-transform active:scale-95 cursor-pointer"
              aria-label={mobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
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
              aria-label="قائمة الجوال"
              className="pointer-events-auto md:hidden mt-2 rounded-2xl apple-glass-soft ring-1 ring-white/[0.08] p-2 flex flex-col gap-0.5"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full text-right px-3.5 py-2.5 rounded-xl text-[14.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
