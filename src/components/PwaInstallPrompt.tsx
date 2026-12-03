'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_STORAGE_KEY = 'pt_sss_pwa_dismissed_until';
const DISMISS_DURATION_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

function subscribeNoop() {
  return () => {};
}

function isStandaloneMode(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isWebkit = /WebKit/.test(ua);
  const isOtherBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
  return isIos && isWebkit && !isOtherBrowser;
}

function isNotDismissed(): boolean {
  const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
  const until = raw ? Number(raw) : 0;
  return Date.now() >= until;
}

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [appInstalled, setAppInstalled] = useState(false);

  const isStandalone = useSyncExternalStore(
    subscribeNoop,
    isStandaloneMode,
    () => true
  );
  const isIos = useSyncExternalStore(subscribeNoop, isIosSafari, () => false);
  const canAutoShow = useSyncExternalStore(
    subscribeNoop,
    isNotDismissed,
    () => false
  );

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore service worker registration errors in unsupported contexts
      });
    }

    if (isStandaloneMode()) return;

    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      setAppInstalled(true);
      setDeferredPrompt(null);
    }

    function handleManualTrigger() {
      if (!isStandaloneMode()) {
        setDismissed(false);
        setManualOpen(true);
      }
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('sss-open-install-prompt', handleManualTrigger);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('sss-open-install-prompt', handleManualTrigger);
    };
  }, []);

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setAppInstalled(true);
        setDeferredPrompt(null);
      }
    } finally {
      setInstalling(false);
    }
  }

  function handleDismiss() {
    localStorage.setItem(
      DISMISS_STORAGE_KEY,
      String(Date.now() + DISMISS_DURATION_MS)
    );
    setDismissed(true);
    setManualOpen(false);
  }

  if (isStandalone || appInstalled || dismissed) return null;

  const shouldShow =
    manualOpen || (canAutoShow && (Boolean(deferredPrompt) || isIos));
  if (!shouldShow) return null;

  return (
    <div
      role="dialog"
      aria-label="Install Aplikasi PT SSS"
      className="no-print fixed inset-x-0 bottom-0 z-50 p-3 sm:bottom-4 sm:left-auto sm:right-4 sm:max-w-sm sm:p-0"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <div className="rounded-2xl border border-blue-200 bg-white p-4 shadow-xl ring-1 ring-slate-900/5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Smartphone className="h-5 w-5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-bold text-slate-900">
                Download Aplikasi ke HP
              </p>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Tutup"
                className="-mr-1 -mt-1 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {deferredPrompt ? (
              <>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Install <strong>PT SSS Absensi</strong> di layar utama HP Anda
                  untuk akses cepat absen selfie &amp; slip gaji.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    disabled={installing}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {installing ? 'Memasang...' : 'Install Sekarang'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Nanti
                  </button>
                </div>
              </>
            ) : isIos ? (
              <div className="mt-1.5 space-y-2 text-xs leading-relaxed text-slate-600">
                <p>
                  Tambahkan <strong>PT SSS Absensi</strong> ke Layar Utama iPhone
                  Anda:
                </p>
                <ol className="space-y-1 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-700">
                  <li className="flex items-center gap-1.5">
                    <span className="font-semibold text-blue-600">1.</span>
                    Ketuk ikon <Share className="inline h-3.5 w-3.5 text-blue-600" />{' '}
                    <strong>Bagikan (Share)</strong> di Safari
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="font-semibold text-blue-600">2.</span>
                    Pilih <PlusSquare className="inline h-3.5 w-3.5 text-slate-700" />{' '}
                    <strong>Tambahkan ke Layar Utama</strong>
                  </li>
                </ol>
              </div>
            ) : (
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Buka menu browser Anda (ikon <strong>⋮</strong> atau{' '}
                <strong>Bagikan</strong>), lalu pilih{' '}
                <strong>Install App</strong> atau{' '}
                <strong>Tambahkan ke Layar Utama</strong>.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
