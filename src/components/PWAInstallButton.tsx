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
      const resp = await fetch('/api/portable-app', { cache: 'no-store' });
      if (!resp.ok) {
        throw new Error('خطا در ساخت بسته آفلاین پرتابل.');
      }
      const htmlText = await resp.text();
      if (
        !htmlText.trimStart().toLowerCase().startsWith('<!doctype html') ||
        !htmlText.includes('id="root"')
      ) {
        throw new Error('فایل دریافت‌شده معتبر نیست. لطفاً یک بار صفحه را رفرش کرده و دوباره تلاش کنید.');
      }
      const sizeMb = (htmlText.length / (1024 * 1024)).toFixed(1);
      const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'NGHSCO-Overhaul-Command-Center-Offline.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2500);
      onNotify?.(
        `فایل تک‌نسخه آفلاین (${sizeMb} مگابایت) دانلود شد — فایل را روی کامپیوتر ذخیره و با مرورگر Chrome یا Edge باز کنید.`
      );
      setShowGuideModal(false);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'خطا در دانلود نسخه پرتابل آفلاین.');
    } finally {
      setDownloadingPortable(false);
    }
  };

  const handleCopyCurrentUrl = async () => {
    try {
      const activeUrl = typeof window !== 'undefined' ? window.location.origin : '';
      if (!activeUrl || activeUrl.startsWith('file:')) return;
      await navigator.clipboard.writeText(activeUrl);
      onNotify?.('لینک فعال فعلی برنامه کپی شد.');
    } catch {
      onNotify?.('لینک را از نوار آدرس بالای مرورگر کپی کنید.');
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
                کل برنامه با تمامی داده‌ها (۱,۵۶۳ فعالیت، نمودارها، گزارش PDF و شیت Data) در{' '}
                <strong>یک فایل HTML بهینه‌شده</strong> دانلود می‌شود. پس از دانلود روی سیستم شرکت، روی فایل کلیک راست کرده و گزینه{' '}
                <strong>Open with &gt; Google Chrome</strong> یا <strong>Microsoft Edge</strong> را بزنید.
              </p>
              <p className="text-[11px] leading-5 text-amber-800 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-lg px-2.5 py-1.5">
                نکته مهم: اگر فایل را داخل پیش‌نمایش‌گر موبایل، تلگرام/واتساپ یا Notepad باز کنید فقط متن و کد دیده می‌شود؛ همچنین در ویندوز اگر کلیک راست روی فایل گزینه Unblock داشت، تیک آن را بزنید تا اسکریپت مرورگر بدون محدودیت اجرا شود.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={downloadingPortable}
                  onClick={handleDownloadPortableApp}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {downloadingPortable
                    ? 'در حال آماده‌سازی فایل آفلاین (تولید نسخه فشرده)...'
                    : 'دانلود فایل دسکتاپ تک‌نسخه آفلاین (.html)'}
                </button>
                <a
                  href="/api/portable-app"
                  download="NGHSCO-Overhaul-Command-Center-Offline.html"
                  className="inline-flex items-center justify-center rounded-lg border border-emerald-300 dark:border-emerald-800 px-3 py-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 whitespace-nowrap"
                >
                  دانلود مستقیم
                </a>
              </div>
            </div>

            {/* Option 2: Browser PWA Desktop App */}
            {!isInstalled && (
              <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-200">
                    {isIOS ? (
                      <Smartphone className="w-4 h-4 text-blue-600 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                    )}
                    روش ۲: نصب مستقیم به عنوان اپلیکیشن دسکتاپ/موبایل (PWA)
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCurrentUrl}
                    className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    کپی لینک فعال
                  </button>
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
                    ۱. آدرس فعال برنامه را مستقیم در مرورگر Safari باز کنید (نه داخل قاب پیش‌نمایش).
                    <br />
                    ۲. در نوار پایین روی دکمه <strong>Share</strong> و سپس <strong>Add to Home Screen</strong> بزنید.
                  </p>
                ) : (
                  <p className="text-xs leading-6 text-slate-700 dark:text-slate-300">
                    آدرس فعال برنامه را در تب مستقل مرورگر <strong>Microsoft Edge</strong> یا <strong>Google Chrome</strong> باز کنید (برای لینک عمومی Shared ابتدا از بالا راست محیط ساخت گزینه <strong>Share</strong> را فعال کنید)، سپس از منوی مرورگر گزینه <strong>Apps &gt; Install this site as an app</strong> را بزنید تا آیکون اختصاصی روی دسکتاپ و Start Menu ساخته شود.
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
