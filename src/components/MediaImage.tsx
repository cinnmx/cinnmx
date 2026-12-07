import React, { useEffect, useMemo, useState } from 'react';
import { Film } from 'lucide-react';
import { pickFallbackGradient } from '../data/localization';

interface MediaImageProps {
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  fallbackLabel?: string;
  compactFallback?: boolean;
}

/**
 * Resilient image component enforcing zero broken image frames:
 * cascades through primary -> secondary URLs before settling on a
 * composed dark obsidian gradient card with subtle typography.
 */
export const MediaImage: React.FC<MediaImageProps> = ({
  src,
  fallbackSrc,
  alt,
  className = '',
  imgClassName = 'object-cover object-center',
  loading = 'lazy',
  fetchPriority = 'auto',
  fallbackLabel,
  compactFallback = false,
}) => {
  const candidates = useMemo(() => {
    const list: string[] = [];
    const addCandidate = (raw?: string | null) => {
      const clean = raw?.trim();
      if (!clean) return;
      // Known hotlink-protected Arabic/cinema CDNs benefit from going directly through /api/img
      const needsDirectProxy =
        clean.startsWith('https://') &&
        /(elcinema\.com|myseed\.tv|myseed\.pics|asia2tv\.pw|animee4up\.com)/i.test(clean);
      if (needsDirectProxy) {
        const proxied = `/api/img?u=${encodeURIComponent(clean)}`;
        if (!list.includes(proxied)) list.push(proxied);
      }
      if (!list.includes(clean)) list.push(clean);
      if (clean.startsWith('https://') && !needsDirectProxy) {
        const proxied = `/api/img?u=${encodeURIComponent(clean)}`;
        if (!list.includes(proxied)) list.push(proxied);
      }
    };
    addCandidate(src);
    if (fallbackSrc?.trim() !== src?.trim()) {
      addCandidate(fallbackSrc);
    }
    return list;
  }, [src, fallbackSrc]);

  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setAttempt(0);
    setLoaded(false);
  }, [src, fallbackSrc]);

  const currentUrl = candidates[attempt];
  const gradient = useMemo(() => pickFallbackGradient(alt || 'cinema'), [alt]);

  if (!currentUrl) {
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-br ${gradient} flex flex-col items-center justify-center text-center select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.06),transparent_60%)]" />
        <Film
          className={`${compactFallback ? 'w-5 h-5 mb-1.5' : 'w-8 h-8 mb-3'} text-white/25`}
          strokeWidth={1.5}
          aria-hidden="true"
        />
        {!compactFallback && (
          <span
            dir="auto"
            className="relative px-4 text-xs sm:text-sm font-medium text-white/60 line-clamp-2 max-w-[90%] text-balance"
          >
            {fallbackLabel || alt}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#141417] ${className}`}>
      {!loaded && <div className="absolute inset-0 skeleton-shimmer" aria-hidden="true" />}
      <img
        src={currentUrl}
        alt={alt}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        referrerPolicy="no-referrer"
        onLoad={(e) => {
          const img = e.currentTarget;
          // Reject 1x1 tracking pixels or invalid tiny placeholders
          if (img.naturalWidth < 16 || img.naturalHeight < 16) {
            setAttempt((prev) => prev + 1);
            setLoaded(false);
            return;
          }
          setLoaded(true);
        }}
        onError={() => {
          setLoaded(false);
          setAttempt((prev) => prev + 1);
        }}
        className={`w-full h-full transition-opacity duration-500 ease-out ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${imgClassName}`}
      />
    </div>
  );
};

interface TitleLogoProps {
  logo?: string | null;
  title: string;
  className?: string;
  headingClassName?: string;
  as?: 'h1' | 'h2';
}

/**
 * Renders an official transparent show/movie logo in Apple TV+ style when available,
 * gracefully reverting to crisp balanced display typography if unavailable.
 */
export const TitleLogo: React.FC<TitleLogoProps> = ({
  logo,
  title,
  className = 'max-h-20 sm:max-h-24 md:max-h-28 max-w-[300px] sm:max-w-[420px]',
  headingClassName = 'text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#f5f5f7] leading-[1.1] text-balance',
  as = 'h1',
}) => {
  const [logoStatus, setLogoStatus] = useState<'loading' | 'ready' | 'failed'>(
    logo ? 'loading' : 'failed'
  );

  useEffect(() => {
    setLogoStatus(logo ? 'loading' : 'failed');
  }, [logo]);

  const Tag = as;

  if (!logo || logoStatus === 'failed') {
    return (
      <Tag dir="auto" className={headingClassName}>
        {title}
      </Tag>
    );
  }

  return (
    <div className="relative flex items-end min-h-[3.5rem] sm:min-h-[5rem]">
      <Tag className="sr-only">{title}</Tag>
      {logoStatus === 'loading' && (
        <span dir="auto" className={`${headingClassName} opacity-90`} aria-hidden="true">
          {title}
        </span>
      )}
      <img
        src={logo}
        alt={title}
        referrerPolicy="no-referrer"
        onLoad={(e) => {
          const img = e.currentTarget;
          if (img.naturalWidth < 60 || img.naturalHeight < 20) {
            setLogoStatus('failed');
            return;
          }
          setLogoStatus('ready');
        }}
        onError={() => setLogoStatus('failed')}
        className={`w-auto object-contain object-right drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)] transition-opacity duration-300 ${className} ${
          logoStatus === 'ready' ? 'opacity-100 relative' : 'opacity-0 absolute pointer-events-none'
        }`}
      />
    </div>
  );
};
