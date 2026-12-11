import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Laptop, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onNotify?: (msg: string) => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ onNotify }) => {
  const { isInstallable, isInstalled, isIOS, isPortableFileMode, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [downloadingPortable, setDownloadingPortable] = useState(false);

  const handleDownloadPortableApp = async () => {
    setDownloadingPortable(true);
    try {
      const resp = await fetch('/api/portable-app');
      if (!resp.ok) {
        throw new Error('خطا در ساخت بسته آفلاین پرتابل.');
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'NGHSCO-Overhaul-Command-Center-Offline.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify?.(
        'نسخه پرتابل تک‌فایل (NGHSCO-Overhaul-Command-Center-Offline.html) دانلود شد — بدون نیاز به نصب IT، فقط رویش دابل‌کلیک کنید.'
      );
      setShowGuideModal(false);
    } catch {
      onNotify?.('خطا در دانلود نسخه پرتابل آفلاین.');
    } finally {
      setDownloadingPortable(false);
    }
  };

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onNotify?.('اپلیکیشن با موفقیت روی دستگاه نصب شد.');
        return;
      }
    }
    setShowGuideModal(true);
  };

  if (isPortableFileMode) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={handlePrimaryClick}
        aria-label="نصب نرم‌افزار یا دانلود نسخه آفلاین"
        title="نصب مستقیم بدون نیاز به دسترسی IT یا دانلود نسخه تک‌فایل آفلاین"
        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          isInstallable
            ? 'border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white'
            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden md:inline">
          {isInstalled ? 'نسخه پرتابل آفلاین' : isInstallable ? 'نصب اپلیکیشن' : 'نصب / دانلود آفلاین'}
        </span>
      </button>

      {showGuideModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
          >
            <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 id="pwa-install-title" className="text-sm font-bold text-slate-900 dark:text-white">
                  نصب و اجرای دسکتاپ بدون نیاز به دسترسی IT و کدنویسی
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  دو روش کاملاً مجاز در سیستم‌های اداری و تحت محدودیت امنیتی شرکت
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="بستن پنجره نصب"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Option 1: Zero-IT Portable Single HTML File */}
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <Laptop className="w-4 h-4 text-emerald-600 shrink-0" />
                روش ۱ (پیشنهادی برای سیستم‌های محدود IT): فایل تک‌نسخه آفلاین (.html)
              </div>
              <p className="text-xs leading-6 text-slate-700 dark:text-slate-300">
                کل برنامه در قالب <strong>یک فایل HTML مستقل</strong> دانلود می‌شود. بدون نیاز به نصب نرم‌افزار (.exe)، بدون کدنویسی و بدون مجوز ادمین IT؛ کافیست روی سیستم کارخانه یا دسکتاپ فقط رویش دابل‌کلیک کنید تا در Edge یا Chrome اجرا شود و با اکسل/XML آفلاین کار کند.
              </p>
              <button
                type="button"
                disabled={downloadingPortable}
                onClick={handleDownloadPortableApp}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {downloadingPortable
                  ? 'در حال آماده‌سازی فایل آفلاین...'
                  : 'دانلود فایل دسکتاپ تک‌نسخه آفلاین (بدون نیاز به نصب)'}
              </button>
            </div>

            {/* Option 2: Browser PWA Desktop App */}
            {!isInstalled && (
              <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-200">
                  {isIOS ? (
                    <Smartphone className="w-4 h-4 text-blue-600 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                  )}
                  روش ۲: نصب مستقیم به عنوان اپلیکیشن دسکتاپ/موبایل (PWA)
                </div>
                {isInstallable ? (
                  <button
                    type="button"
                    onClick={handlePrimaryClick}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    نصب فوری روی دسکتاپ (بدون نصاب exe)
                  </button>
                ) : isIOS ? (
                  <p className="text-xs leading-6 text-slate-700 dark:text-slate-300">
                    ۱. در نوار پایین مرورگر Safari روی دکمه <strong>Share</strong> بزنید.
                    <br />
                    ۲. گزینه <strong>Add to Home Screen</strong> را انتخاب کنید.
                  </p>
                ) : (
                  <p className="text-xs leading-6 text-slate-700 dark:text-slate-300">
                    در مرورگر <strong>Microsoft Edge</strong> یا <strong>Google Chrome</strong> آدرس لینک برنامه را باز کنید، سپس از منوی بالا راست (<strong>⋮</strong> یا <strong>⋯</strong>) گزینه <strong>Apps &gt; Install this site as an app</strong> را بزنید تا آیکون اختصاصی برنامه روی دسکتاپ و Start Menu ویندوز ساخته شود (بدون نیاز به دسترسی ادمین IT).
                  </p>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
