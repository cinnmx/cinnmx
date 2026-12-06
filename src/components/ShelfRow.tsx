import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AppLanguage } from '../types/media';

interface ShelfRowProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  lang?: AppLanguage;
  children: React.ReactNode;
  className?: string;
}

export const ShelfRow: React.FC<ShelfRowProps> = ({
  title,
  subtitle,
  actionLabel,
  onAction,
  lang = 'ar',
  children,
  className = '',
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const isRtl = lang === 'ar';

  const checkScroll = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 12) {
      setCanScrollPrev(false);
      setCanScrollNext(false);
      return;
    }
    const offset = isRtl ? Math.abs(el.scrollLeft) : el.scrollLeft;
    setCanScrollPrev(offset > 16);
    setCanScrollNext(offset < maxScroll - 16);
  }, [isRtl]);

  useEffect(() => {
    checkScroll();
    const timer = window.setTimeout(checkScroll, 350);
    window.addEventListener('resize', checkScroll);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', checkScroll);
    };
  }, [checkScroll, children]);

  const scrollByDirection = (direction: 'next' | 'prev') => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(300, Math.round(el.clientWidth * 0.78));
    const delta = isRtl
      ? direction === 'next'
        ? -step
        : step
      : direction === 'next'
      ? step
      : -step;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <section className={`relative group/shelf shelf-optimize ${className}`}>
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 mb-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[19px] sm:text-[22px] font-semibold tracking-tight text-[#f5f5f7] leading-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 text-[13px] text-[#86868b] truncate">{subtitle}</p>
          )}
        </div>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="text-[13px] font-medium text-[#a1a1a6] hover:text-[#f5f5f7] inline-flex items-center gap-0.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{actionLabel}</span>
            {isRtl ? (
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      <div className="relative max-w-[1440px] mx-auto">
        {canScrollPrev && (
          <button
            type="button"
            onClick={() => scrollByDirection('prev')}
            aria-label={`Previous in ${title}`}
            className={`hidden lg:flex absolute ${
              isRtl ? 'right-2' : 'left-2'
            } top-[38%] -translate-y-1/2 z-20 w-10 h-10 rounded-full apple-glass border border-white/[0.12] items-center justify-center text-[#f5f5f7] opacity-0 group-hover/shelf:opacity-100 transition-opacity duration-200 hover:bg-white/20 cursor-pointer`}
          >
            {isRtl ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        )}

        {canScrollNext && (
          <button
            type="button"
            onClick={() => scrollByDirection('next')}
            aria-label={`Next in ${title}`}
            className={`hidden lg:flex absolute ${
              isRtl ? 'left-2' : 'right-2'
            } top-[38%] -translate-y-1/2 z-20 w-10 h-10 rounded-full apple-glass border border-white/[0.12] items-center justify-center text-[#f5f5f7] opacity-0 group-hover/shelf:opacity-100 transition-opacity duration-200 hover:bg-white/20 cursor-pointer`}
          >
            {isRtl ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
          </button>
        )}

        <div
          ref={scrollerRef}
          onScroll={checkScroll}
          className="flex gap-3.5 sm:gap-4 lg:gap-5 overflow-x-auto no-scrollbar shelf-edge-fade px-4 sm:px-8 lg:px-12 pb-2 scroll-smooth"
        >
          {children}
        </div>
      </div>
    </section>
  );
};

export const ShelfSkeleton: React.FC<{ variant?: 'poster' | 'landscape'; count?: number }> = ({
  variant = 'poster',
  count = 7,
}) => (
  <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
    <div className="h-6 w-44 rounded-md skeleton-shimmer mb-4" />
    <div className="flex gap-4 overflow-hidden">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={
            variant === 'landscape'
              ? 'shrink-0 w-[268px] sm:w-[320px] lg:w-[356px]'
              : 'shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]'
          }
        >
          <div
            className={`rounded-xl skeleton-shimmer ${
              variant === 'landscape' ? 'aspect-video' : 'aspect-[2/3]'
            }`}
          />
          {variant === 'poster' && (
            <>
              <div className="h-3.5 w-3/4 rounded skeleton-shimmer mt-2.5" />
              <div className="h-3 w-1/2 rounded skeleton-shimmer mt-1.5" />
            </>
          )}
        </div>
      ))}
    </div>
  </div>
);
