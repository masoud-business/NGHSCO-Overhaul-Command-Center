import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import type {
  AccentThemeId,
  FontFamilySetting,
  FontScaleSetting,
  NumeralSystemSetting,
  TableDensitySetting,
  ThemeModeSetting,
  UserPreferences,
} from '../types/overhaul';
import { ACCENT_PALETTES, DEFAULT_USER_PREFERENCES } from '../utils/preferences';
import { formatNumberFa } from '../utils/format';

export type SettingsModalTab = 'display' | 'ai_server';

interface ServerProviderStatus {
  id: 'gemini' | 'deepseek' | 'qwen' | 'iran_gateway' | 'local_ollama';
  name: string;
  region: string;
  configured: boolean;
  models: string[];
  envHint: string;
  offlineResilient: boolean;
}

interface UserSettingsModalProps {
  open: boolean;
  initialTab?: SettingsModalTab;
  preferences: UserPreferences;
  onChange: (next: UserPreferences) => void;
  onClose: () => void;
}

const THEME_OPTIONS: { id: ThemeModeSetting; label: string; desc: string }[] = [
  { id: 'light', label: 'روشن استاندارد', desc: 'مناسب کار روزانه و چاپ' },
  { id: 'dark', label: 'تاریک صنعتی', desc: 'مناسب اتاق کنترل شبانه' },
  { id: 'high_contrast', label: 'کنتراست بالا', desc: 'مناسب ویدئو پروژکتور و سالن جلسه' },
];

const FONT_FAMILY_OPTIONS: { id: FontFamilySetting; label: string }[] = [
  { id: 'vazirmatn', label: 'وزیرمتن (Vazirmatn — مدرن)' },
  { id: 'tahoma', label: 'تاهوما (Tahoma — اداری)' },
  { id: 'system', label: 'فونت پیش‌فرض سیستم' },
];

const FONT_SCALE_OPTIONS: { id: FontScaleSetting; label: string; px: string }[] = [
  { id: 'compact', label: 'فشرده', px: '14px' },
  { id: 'standard', label: 'استاندارد', px: '15px' },
  { id: 'large', label: 'بزرگ', px: '16px' },
  { id: 'presentation', label: 'اتاق مانیتورینگ', px: '17px' },
];

const ENV_TEMPLATE_SNIPPET = `# نمونه متغیرهای محیطی سرور (در پنل Secrets یا فایل .env روی سرور وارد کنید)
DEEPSEEK_API_KEY="YOUR_DEEPSEEK_KEY"
QWEN_API_KEY="YOUR_DASHSCOPE_QWEN_KEY"

# درگاه هوش مصنوعی داخلی ایران (AvalAI / GapGPT / Liara / Metis)
IRAN_AI_API_KEY="YOUR_IRAN_GATEWAY_KEY"
IRAN_AI_BASE_URL="https://api.avalai.ir/v1"

# سرور محلی اینترانت کارخانه (Ollama / vLLM — بدون نیاز به اینترنت)
LOCAL_LLM_BASE_URL="http://127.0.0.1:11434"
LOCAL_LLM_MODEL="qwen2.5:14b"`;

export const UserSettingsModal: React.FC<UserSettingsModalProps> = ({
  open,
  initialTab = 'display',
  preferences,
  onChange,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsModalTab>(initialTab);
  const [providers, setProviders] = useState<ServerProviderStatus[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string; latencyMs?: number }>
  >({});
  const [copiedEnv, setCopiedEnv] = useState(false);

  const fetchServerProviders = async () => {
    if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
      setProviders([]);
      setLoadingProviders(false);
      return;
    }
    setLoadingProviders(true);
    try {
      const res = await fetch('/api/ai/providers');
      if (!res.ok) throw new Error('err');
      const data = (await res.json()) as { providers?: ServerProviderStatus[] };
      setProviders(Array.isArray(data.providers) ? data.providers : []);
    } catch {
      setProviders([]);
    } finally {
      setLoadingProviders(false);
    }
  };

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      if (initialTab === 'ai_server') {
        void fetchServerProviders();
      }
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (open && activeTab === 'ai_server' && providers.length === 0) {
      void fetchServerProviders();
    }
  }, [open, activeTab, providers.length]);

  if (!open) return null;

  const patch = (partial: Partial<UserPreferences>) => {
    onChange({ ...preferences, ...partial });
  };

  const handleTestProvider = async (providerId: ServerProviderStatus['id']) => {
    setTestingId(providerId);
    try {
      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: providerId }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; latencyMs?: number };
      setTestResults((prev) => ({
        ...prev,
        [providerId]: {
          ok: Boolean(data.ok),
          message: data.message ?? (res.ok ? 'اتصال برقرار است' : 'خطا در اتصال'),
          latencyMs: data.latencyMs,
        },
      }));
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: { ok: false, message: 'ارتباط با مسیر بررسی سرور برقرار نشد.' },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(ENV_TEMPLATE_SNIPPET);
      setCopiedEnv(true);
      setTimeout(() => setCopiedEnv(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="تنظیمات کاربری و راهنمای اتصال هوش مصنوعی"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                تنظیمات کاربری، نمایش و وضعیت سرویس‌های هوش مصنوعی
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                شخصی‌سازی کامل رابط کاربری + پایش زنده و راهنمای امن تنظیم کلیدهای API روی سرور
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن تنظیمات"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Top Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-slate-50/70 dark:bg-slate-950/50">
          <button
            type="button"
            onClick={() => setActiveTab('display')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'display'
                ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            ظاهر، فونت و نمایش
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ai_server')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'ai_server'
                ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            تنظیمات سرور هوش مصنوعی (API)
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-6 text-xs">
          {activeTab === 'display' ? (
            <>
              {/* Theme Mode */}
              <section className="space-y-2.5">
                <h3 className="font-bold text-slate-900 dark:text-slate-100">
                  حالت نمایش (Theme Mode)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {THEME_OPTIONS.map((t) => {
                    const active = preferences.themeMode === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => patch({ themeMode: t.id })}
                        className={`rounded-xl border p-3 text-right transition-all cursor-pointer ${
                          active
                            ? 'border-blue-600 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-950/30 ring-2 ring-blue-500/20'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100">
                          {t.id === 'light' && <Sun className="w-3.5 h-3.5 text-amber-500" />}
                          {t.id === 'dark' && <Moon className="w-3.5 h-3.5 text-indigo-400" />}
                          {t.id === 'high_contrast' && (
                            <Monitor className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200" />
                          )}
                          {t.label}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {t.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Accent Color Palette */}
              <section className="space-y-2.5">
                <h3 className="font-bold text-slate-900 dark:text-slate-100">
                  پالت رنگ تاکیدی (Accent Color)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(Object.keys(ACCENT_PALETTES) as AccentThemeId[]).map((accentId) => {
                    const pal = ACCENT_PALETTES[accentId];
                    const active = preferences.accent === accentId;
                    return (
                      <button
                        key={accentId}
                        type="button"
                        onClick={() => patch({ accent: accentId })}
                        className={`rounded-xl border p-2.5 flex flex-col items-center gap-2 transition-all cursor-pointer ${
                          active
                            ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <span
                          className="w-6 h-6 rounded-full border border-black/10"
                          style={{ backgroundColor: pal.primary }}
                        />
                        <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                          {pal.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Typography: Font Family & Font Size */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-slate-100">
                    فونت رابط کاربری
                  </label>
                  <select
                    value={preferences.fontFamily}
                    onChange={(e) => patch({ fontFamily: e.target.value as FontFamilySetting })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {FONT_FAMILY_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-slate-100">
                    سایز متن و مقیاس نمایش
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FONT_SCALE_OPTIONS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => patch({ fontScale: s.id })}
                        className={`rounded-lg border px-2.5 py-1.5 text-center font-semibold transition-colors cursor-pointer ${
                          preferences.fontScale === s.id
                            ? 'nav-accent-active border-transparent'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {s.label} ({s.px})
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Advanced Data Display Options */}
              <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-slate-100">
                    نمایش ارقام (Numerals)
                  </label>
                  <div className="flex gap-1.5">
                    {(
                      [
                        { id: 'persian', label: 'فارسی (۱۲۳)' },
                        { id: 'latin', label: 'لاتین (123)' },
                      ] as { id: NumeralSystemSetting; label: string }[]
                    ).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => patch({ numeralSystem: n.id })}
                        className={`flex-1 rounded-lg border px-2 py-1.5 font-semibold cursor-pointer ${
                          preferences.numeralSystem === n.id
                            ? 'nav-accent-active border-transparent'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {n.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-slate-100">
                    چگالی جداول داده
                  </label>
                  <div className="flex gap-1.5">
                    {(
                      [
                        { id: 'comfortable', label: 'راحت' },
                        { id: 'compact', label: 'فشرده' },
                      ] as { id: TableDensitySetting; label: string }[]
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => patch({ tableDensity: d.id })}
                        className={`flex-1 rounded-lg border px-2 py-1.5 font-semibold cursor-pointer ${
                          preferences.tableDensity === d.id
                            ? 'nav-accent-active border-transparent'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-slate-100">
                    انیمیشن نمودارها
                  </label>
                  <button
                    type="button"
                    onClick={() => patch({ chartAnimations: !preferences.chartAnimations })}
                    className={`w-full rounded-lg border px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                      preferences.chartAnimations
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {preferences.chartAnimations ? 'فعال (پویا)' : 'غیرفعال (سریع)'}
                  </button>
                </div>
              </section>
            </>
          ) : (
            /* TAB 2: Secure Server AI Configuration Guide & Live Diagnostics (Zero Browser Key Inputs) */
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5 flex items-start gap-2.5 text-emerald-900 dark:text-emerald-200">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1 leading-5">
                  <div className="font-bold">
                    امنیت کلیدهای API (بدون ورود کلید در مرورگر)
                  </div>
                  <p className="text-[11px]">
                    برای حفظ امنیت کامل کلیدهای سازمانی، کلید API در مرورگر ذخیره نمی‌شود و فقط از طریق متغیرهای محیطی امن سرور خوانده می‌شود. سرویس <strong>Gemini AI</strong> به‌صورت پیش‌فرض آماده است و برای سایر مدل‌ها کافی است نام متغیر مربوطه را در پنل <strong>Secrets</strong> یا فایل <span className="font-mono">.env</span> سرور ثبت کنید.
                  </p>
                </div>
              </div>

              {/* Live Server Provider Status & Connection Test */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 dark:text-white">
                    وضعیت زنده ارائه‌دهندگان روی سرور
                  </h3>
                  <button
                    type="button"
                    disabled={loadingProviders}
                    onClick={() => void fetchServerProviders()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingProviders ? 'animate-spin' : ''}`} />
                    بررسی مجدد سرور
                  </button>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {providers.map((p) => {
                    const testRes = testResults[p.id];
                    return (
                      <div
                        key={p.id}
                        className="p-3 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {p.name}
                            </span>
                            <span
                              className={`text-[10.5px] font-bold ${
                                p.configured
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {p.configured ? '● تنظیم‌شده و آماده' : '○ نیاز به تنظیم در سرور'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            متغیر محیطی مورد نیاز:{' '}
                            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                              {p.envHint}
                            </span>
                          </div>
                          {testRes && (
                            <div
                              className={`text-[11px] font-medium ${
                                testRes.ok
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {testRes.message}
                              {testRes.latencyMs ? ` (${formatNumberFa(testRes.latencyMs)} ms)` : ''}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={testingId === p.id}
                          onClick={() => void handleTestProvider(p.id)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                        >
                          {testingId === p.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          )}
                          تست اتصال
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Exact Step-by-Step Setup Instructions */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-900 dark:text-white">
                    راهنمای گام‌به‌گام فعال‌سازی سایر مدل‌ها (DeepSeek، Qwen، درگاه ایران، سرور محلی)
                  </h4>
                  <button
                    type="button"
                    onClick={() => void handleCopySnippet()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold cursor-pointer"
                  >
                    {copiedEnv ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedEnv ? 'کپی شد' : 'کپی نمونه .env'}
                  </button>
                </div>

                <ol className="list-decimal pr-4 space-y-1.5 text-[11.5px] leading-5 text-slate-700 dark:text-slate-300">
                  <li>
                    <strong>در محیط آنلاین (AI Studio):</strong> از منوی تنظیمات بالا وارد بخش{' '}
                    <span className="font-mono font-semibold">Settings → Secrets</span> شوید، نام متغیر (مثلاً{' '}
                    <span className="font-mono font-semibold">DEEPSEEK_API_KEY</span> یا{' '}
                    <span className="font-mono font-semibold">IRAN_AI_API_KEY</span>) و مقدار کلید را اضافه کرده و ذخیره کنید.
                  </li>
                  <li>
                    <strong>در نصب محلی / سرور اینترانت کارخانه:</strong> فایل{' '}
                    <span className="font-mono font-semibold">.env</span> را کنار{' '}
                    <span className="font-mono font-semibold">package.json</span> ایجاد کرده و خطوط نمونه زیر را با کلید واقعی تکمیل کنید و سرور را مجدداً اجرا نمایید.
                  </li>
                  <li>
                    پس از ثبت، روی دکمه <strong>«بررسی مجدد سرور»</strong> و <strong>«تست اتصال»</strong> در همین پنجره کلیک کنید تا وضعیت آن به «آماده» تغییر کند.
                  </li>
                </ol>

                <pre
                  dir="ltr"
                  className="rounded-lg bg-slate-900 text-slate-100 p-3 text-[10.5px] font-mono text-left overflow-x-auto leading-5"
                >
                  {ENV_TEMPLATE_SNIPPET}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between">
          {activeTab === 'display' ? (
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_USER_PREFERENCES })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              بازگشت به پیش‌فرض
            </button>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              بدون نیاز به اینترنت: موتور تحلیل مهندسی آفلاین همیشه فعال است
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn-accent rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer"
          >
            تایید و بستن
          </button>
        </div>
      </div>
    </div>
  );
};
