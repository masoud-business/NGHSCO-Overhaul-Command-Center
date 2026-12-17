import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Laptop, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../utils/i18n';
import { BrandLogo } from './BrandLogo';

interface PWAInstallButtonProps {
  onNotify?: (msg: string) => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ onNotify }) => {
  const { tr } = useI18n();
  const { isInstallable, isInstalled, isIOS, isPortableFileMode, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [downloadingPortable, setDownloadingPortable] = useState(false);

  const handleDownloadPortableApp = async () => {
    setDownloadingPortable(true);
    try {
      const resp = await fetch('/api/portable-app', { cache: 'no-store' });
      if (!resp.ok) {
        throw new Error(tr('خطا در ساخت بسته آفلاین پرتابل.', 'Error building portable offline bundle.'));
      }
      const htmlText = await resp.text();
      if (
        !htmlText.trimStart().toLowerCase().startsWith('<!doctype html') ||
        !htmlText.includes('id="root"')
      ) {
        throw new Error(
          tr(
            'فایل دریافت‌شده معتبر نیست. لطفاً یک بار صفحه را رفرش کرده و دوباره تلاش کنید.',
            'Invalid portable HTML response received. Please refresh and try again.'
          )
        );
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
        tr(
          `فایل تک‌نسخه آفلاین (${sizeMb} مگابایت) دانلود شد — فایل را روی کامپیوتر ذخیره و با مرورگر Chrome یا Edge باز کنید.`,
          `Offline single-file package (${sizeMb} MB) downloaded — save and open it in Google Chrome or Microsoft Edge.`
        )
      );
      setShowGuideModal(false);
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : tr('خطا در دانلود نسخه پرتابل آفلاین.', 'Failed to download portable offline bundle.')
      );
    } finally {
      setDownloadingPortable(false);
    }
  };

  const handleCopyCurrentUrl = async () => {
    try {
      const activeUrl = typeof window !== 'undefined' ? window.location.origin : '';
      if (!activeUrl || activeUrl.startsWith('file:')) return;
      await navigator.clipboard.writeText(activeUrl);
      onNotify?.(tr('لینک فعال فعلی برنامه کپی شد.', 'Active application URL copied.'));
    } catch {
      onNotify?.(
        tr('لینک را از نوار آدرس بالای مرورگر کپی کنید.', 'Copy the URL directly from your browser address bar.')
      );
    }
  };

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onNotify?.(tr('اپلیکیشن با موفقیت روی دستگاه نصب شد.', 'Application installed successfully.'));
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
        aria-label={tr('نصب نرم‌افزار یا دانلود نسخه آفلاین', 'Install app or download offline package')}
        title={tr(
          'نصب مستقیم بدون نیاز به دسترسی IT یا دانلود نسخه تک‌فایل آفلاین',
          'Install desktop PWA or download standalone offline HTML'
        )}
        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          isInstallable
            ? 'border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white'
            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden md:inline">
          {isInstalled
            ? tr('نسخه پرتابل آفلاین', 'Offline Portable')
            : isInstallable
            ? tr('نصب اپلیکیشن', 'Install App')
            : tr('نصب / دانلود آفلاین', 'Install / Offline')}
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
                <div className="flex items-center gap-2.5">
                  <BrandLogo framed imgClassName="h-8 w-auto object-contain" />
                  <div>
                    <h3 id="pwa-install-title" className="text-sm font-bold text-slate-900 dark:text-white">
                      {tr(
                        'نصب و اجرای دسکتاپ بدون نیاز به دسترسی IT',
                        'Zero-IT Desktop Installation & Offline Execution'
                      )}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {tr(
                        'دو روش کاملاً مجاز در سیستم‌های اداری و تحت محدودیت امنیتی شرکت',
                        'Two IT-friendly ways to run on restricted corporate workstations'
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label={tr('بستن پنجره نصب', 'Close install modal')}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Option 1: Zero-IT Portable Single HTML File */}
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  <Laptop className="w-4 h-4 text-emerald-600 shrink-0" />
                  {tr(
                    'روش ۱ (پیشنهادی برای سیستم‌های محدود IT): فایل تک‌نسخه آفلاین (.html)',
                    'Method 1 (Recommended for IT-restricted PCs): Single-File Offline Bundle (.html)'
                  )}
                </div>
                <p className="text-xs leading-6 text-slate-700 dark:text-slate-300">
                  {tr(
                    'کل برنامه با تمامی داده‌ها (۱,۵۶۳ فعالیت، نمودارها، گزارش PDF و شیت Data) در یک فایل HTML بهینه‌شده دانلود می‌شود. پس از دانلود روی فایل کلیک راست کرده و با Google Chrome یا Microsoft Edge باز کنید.',
                    'The complete platform including all 1,563 tasks, charts, PDF builder, and Data Sheet downloads as a self-contained HTML file. Right-click and open with Google Chrome or Microsoft Edge.'
                  )}
                </p>
                <p className="text-[11px] leading-5 text-amber-800 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-lg px-2.5 py-1.5">
                  {tr(
                    'نکته مهم: اگر فایل را داخل پیش‌نمایش‌گر موبایل، تلگرام/واتساپ یا Notepad باز کنید فقط متن و کد دیده می‌شود؛ همچنین در ویندوز اگر کلیک راست روی فایل گزینه Unblock داشت، تیک آن را بزنید.',
                    'Important: Do not open inside messaging app previews or Notepad. On Windows, check Properties -> Unblock if blocked, then open directly in Chrome or Edge.'
                  )}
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
                      ? tr('در حال آماده‌سازی فایل آفلاین...', 'Building offline bundle...')
                      : tr('دانلود فایل دسکتاپ تک‌نسخه آفلاین (.html)', 'Download Offline Desktop HTML (.html)')}
                  </button>
                  <a
                    href="/api/portable-app"
                    download="NGHSCO-Overhaul-Command-Center-Offline.html"
                    className="inline-flex items-center justify-center rounded-lg border border-emerald-300 dark:border-emerald-800 px-3 py-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 whitespace-nowrap"
                  >
                    {tr('دانلود مستقیم', 'Direct Link')}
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
                      {tr(
                        'روش ۲: نصب مستقیم به عنوان اپلیکیشن دسکتاپ/موبایل (PWA)',
                        'Method 2: Install as Native Desktop / Mobile App (PWA)'
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCurrentUrl}
                      className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {tr('کپی لینک فعال', 'Copy Active URL')}
                    </button>
                  </div>
                  {isInstallable ? (
                    <button
                      type="button"
                      onClick={handlePrimaryClick}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      {tr('نصب فوری روی دسکتاپ (بدون نصاب exe)', 'Instant Desktop Install (No .exe needed)')}
                    </button>
                  ) : isIOS ? (
                    <p className="text-xs leading-6 text-slate-700 dark:text-slate-300">
                      {tr(
                        '۱. آدرس فعال برنامه را مستقیم در Safari باز کنید. ۲. دکمه Share و سپس Add to Home Screen را بزنید.',
                        '1. Open the active URL directly in Safari. 2. Tap Share -> Add to Home Screen.'
                      )}
                    </p>
                  ) : (
                    <p className="text-xs leading-6 text-slate-700 dark:text-slate-300">
                      {tr(
                        'آدرس فعال برنامه را در تب مستقل Microsoft Edge یا Google Chrome باز کرده و از منوی مرورگر گزینه Apps > Install this site as an app را انتخاب کنید.',
                        'Open the active URL in a standalone Edge or Chrome tab and choose Apps > Install this site as an app.'
                      )}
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
