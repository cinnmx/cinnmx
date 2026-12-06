import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { getStrings } from '../data/i18n';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { AppLanguage } from '../types/media';

interface PWABannerProps {
  lang: AppLanguage;
  bottomOffsetClass?: string;
}

const DISMISS_SESSION_KEY = 'cinema_plus_pwa_banner_dismissed_v1';

export const PWABanner: React.FC<PWABannerProps> = ({
  lang,
  bottomOffsetClass = 'bottom-20',
}) => {
  const strings = getStrings(lang);
  const { canInstallNative, isInstalled, isIOS, isMobile, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Auto-surface the mobile PWA install notification gently after first paint on phone viewports
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 1200);
    return () => window.clearTimeout(t);
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleInstallClick = async () => {
    if (canInstallNative) {
      const res = await install();
      if (res === 'accepted') {
        handleDismiss();
      }
      return;
    }
    setShowGuideModal(true);
  };

  const showMobileNotification = ready && isMobile && !isInstalled && !dismissed;

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="fixed top-16 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-[65] px-4 py-2 rounded-full bg-amber-500/95 text-[#08080a] text-[12.5px] font-semibold flex items-center justify-center gap-2 shadow-xl"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>{strings.pwa.offlineBanner}</span>
        </div>
      )}

      {showMobileNotification && (
        <aside
          aria-label={strings.pwa.bannerTitle}
          className={`fixed inset-x-3 ${bottomOffsetClass} md:hidden z-[45] rounded-2xl apple-glass-soft border border-white/[0.14] p-3.5 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.85)]`}
        >
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#0a84ff]/15 border border-[#0a84ff]/30 flex items-center justify-center shrink-0 text-[#0a84ff]">
              <Smartphone className="w-5 h-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-[14px] font-semibold text-[#f5f5f7] leading-snug">
                  {strings.pwa.bannerTitle}
                </h2>
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label={strings.pwa.later}
                  className="w-8 h-8 -mt-1 -ml-1 rounded-full hover:bg-white/[0.08] text-[#86868b] hover:text-[#f5f5f7] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-0.5 text-[12px] text-[#a1a1a6] leading-relaxed">
                {isIOS ? strings.pwa.bannerDescIOS : strings.pwa.bannerDescAndroid}
              </p>

              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="h-9 px-4 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isIOS && !canInstallNative ? (
                    <Share className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {canInstallNative ? strings.pwa.installNow : strings.pwa.howToInstall}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleDismiss}
                  className="h-9 px-3 rounded-xl text-[12.5px] font-medium text-[#a1a1a6] hover:text-[#f5f5f7] hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  {strings.pwa.later}
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={strings.pwa.iosGuideTitle}
          className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#141418] border border-white/[0.12] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[16px] font-semibold text-[#f5f5f7]">
                {strings.pwa.iosGuideTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label={strings.detail.close}
                className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-[#f5f5f7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-[13.5px] text-[#d1d1d6] leading-relaxed">
              {isIOS ? (
                <>
                  <p className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.07]">
                    {strings.pwa.iosStep1}
                  </p>
                  <p className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.07]">
                    {strings.pwa.iosStep2}
                  </p>
                </>
              ) : (
                <p className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.07]">
                  {lang === 'en'
                    ? 'Open your browser menu (⋮) and choose "Install app" or "Add to Home screen".'
                    : 'افتح قائمة المتصفح (⋮) واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
