import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Cpu,
  FileCheck2,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
  Server,
  ShieldAlert,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import type { GlobalFilters, OverhaulProjectState } from '../types/overhaul';
import {
  buildOfflineStoAuditReport,
  computeDataSheetSnapshot,
  computeExecutiveKpis,
  computeParetoAnalysis,
} from '../utils/analytics';
import { formatNum } from '../utils/format';

interface ProviderInfo {
  id: 'gemini' | 'deepseek' | 'qwen' | 'iran_gateway' | 'local_ollama';
  name: string;
  region: string;
  models: string[];
  configured: boolean;
  envHint: string;
  offlineResilient: boolean;
}

interface AiAnalysisHubProps {
  state: OverhaulProjectState;
  filters: GlobalFilters;
  onApplyToExecutiveNote: (note: string) => void;
  onOpenAiSettings?: () => void;
}

const ANALYSIS_PRESETS = [
  {
    id: 'executive_audit',
    label: 'ممیزی جامع مدیر اورهال (Executive STO Audit)',
    description: 'ارزیابی کلان پیشرفت، SPI، مسیر بحرانی و ۳ تصمیم فوری برای مدیرعامل',
  },
  {
    id: 'bottleneck_recovery',
    label: 'ریشه‌یابی گلوگاه و برنامه جبرانی ۴۸ ساعته',
    description: 'تحلیل وال‌اسکیل کوره، نسوزکاری، اسکرابرها و Crash Plan شیفت شب',
  },
  {
    id: 'manpower_productivity',
    label: 'تحلیل نیروی انسانی و بهره‌وری پیمانکاران',
    description: 'نسبت نفر-ساعت به نفر-روز، کمبود نیرو و بازده شیفت‌ها',
  },
  {
    id: 'uiux_bi_review',
    label: 'نقد تخصصی BI، UI/UX و داشبورد',
    description: 'ارزیابی سختگیرانه نمودارها، جریان هماهنگی و پیشنهادهای ارتقای گرافیک/تجربه کاربری',
  },
  {
    id: 'custom',
    label: 'پرسش و سناریوی اختصاصی (Custom)',
    description: 'اجرای دقیق دستور دلخواه شما روی داده‌های زنده اورهال ۱۴۰۵',
  },
] as const;

function renderInlineBold(text: string): React.ReactNode[] {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, i) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={i} className="font-bold text-slate-900 dark:text-white">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{seg}</React.Fragment>;
  });
}

const SafeFormattedReport: React.FC<{ content: string }> = ({ content }) => {
  const lines = content.split(/\r?\n/);
  return (
    <div className="space-y-2 text-xs leading-7 text-slate-800 dark:text-slate-200">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1.5" />;
        }
        if (line.startsWith('### ')) {
          return (
            <h5
              key={idx}
              className="text-xs font-bold text-slate-900 dark:text-slate-100 pt-2"
            >
              {renderInlineBold(line.slice(4))}
            </h5>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h4
              key={idx}
              className="text-sm font-extrabold text-blue-800 dark:text-blue-300 pt-3 pb-1 border-b border-slate-200/80 dark:border-slate-800"
            >
              {renderInlineBold(line.slice(3))}
            </h4>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h3
              key={idx}
              className="text-base font-extrabold text-slate-900 dark:text-white pb-1.5 border-b border-slate-200 dark:border-slate-800"
            >
              {renderInlineBold(line.slice(2))}
            </h3>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pr-1">
              <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />
              <p className="flex-1">{renderInlineBold(line.replace(/^[-*•]\s+/, ''))}</p>
            </div>
          );
        }
        const numberedMatch = line.match(/^(\d+[.)])\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pr-1">
              <span className="font-bold text-blue-700 dark:text-blue-400 tabular-nums shrink-0">
                {numberedMatch[1]}
              </span>
              <p className="flex-1">{renderInlineBold(numberedMatch[2])}</p>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
};

export const AiAnalysisHub: React.FC<AiAnalysisHubProps> = ({
  state,
  filters,
  onApplyToExecutiveNote,
  onOpenAiSettings,
}) => {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(true);
  const [selectedProvider, setSelectedProvider] = useState<ProviderInfo['id']>('gemini');
  const [selectedModel, setSelectedModel] = useState<string>('gemini-4-hydrogen');
  const [analysisType, setAnalysisType] = useState<string>('executive_audit');
  const [customQuestion, setCustomQuestion] = useState<string>('');
  const [runningAi, setRunningAi] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultText, setResultText] = useState<string>('');
  const [resultMeta, setResultMeta] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [appliedNote, setAppliedNote] = useState(false);

  const liveContextPayload = useMemo(() => {
    const kpis = computeExecutiveKpis(state, filters);
    const ds = computeDataSheetSnapshot(state.dataSheetRows);
    const pareto = computeParetoAnalysis(state.issues, filters);
    const criticalTasks = state.tasks
      .filter((t) => t.critical)
      .slice(0, 6)
      .map((t) => ({
        wbs: t.wbs,
        name: t.taskName,
        discipline: t.discipline,
        area: t.area,
        actualPct: t.percentComplete,
        planPct: t.plannedPercentAtDay10,
        status: t.status,
        delayReason: t.delayReason,
      }));
    return {
      project: state.projectName,
      dataSheetActiveDay: ds.activeDay,
      dataSheetDate: ds.activeDateJalali,
      dataSheetActualHrs: ds.overhaulActualHrs,
      dataSheetPlanHrs: ds.overhaulPlanHrs,
      dataSheetTotalPlanHrs: ds.totalBaselinePlanHrs,
      dataSheetActualPct: ds.overhaulActualPct,
      dataSheetPlanPct: ds.overhaulPlanPct,
      dataSheetVariancePct: ds.variancePct,
      dataSheetSpi: ds.spi,
      weather: `${ds.weather} (${ds.minTemp}..${ds.maxTemp} C)`,
      disciplines: ds.disciplineDonuts.map((d) => ({
        name: d.label,
        actualPct: d.actualPct,
        planPct: d.planPct,
        actualHrs: d.actualHrs,
        varianceHrs: d.varianceHrs,
      })),
      areas: ds.areaDonuts.map((a) => ({
        name: a.label,
        actualPct: a.actualPct,
        planPct: a.planPct,
        actualHrs: a.actualHrs,
      })),
      mspKpis: {
        reportDay: filters.reportDay,
        actualPct: kpis.actualProgressPct,
        plannedPct: kpis.plannedProgressPct,
        spi: kpis.spi,
        eacDay: kpis.forecastFinishDay,
        manpowerToday: kpis.manpowerTodayTotal,
        safeDaysStreak: kpis.safeDaysStreak,
      },
      criticalTasks,
      topParetoCauses: pareto.slice(0, 4),
      coordinationBottlenecks: state.coordinationStages.map((s) => ({
        stage: s.shortTitle,
        progressPct: s.progressPct,
        status: s.status,
        activePermits: s.activePermits,
        blocker: s.blockerNote,
      })),
    };
  }, [state, filters]);

  const isPortableOfflineFile =
    typeof window !== 'undefined' && window.location.protocol === 'file:';

  const reloadProviders = async () => {
    if (isPortableOfflineFile) {
      setProviders([]);
      setLoadingProviders(false);
      return;
    }
    setLoadingProviders(true);
    try {
      const res = await fetch('/api/ai/providers');
      if (!res.ok) throw new Error('پاسخ سرور هوش مصنوعی دریافت نشد');
      const data = (await res.json()) as { providers?: ProviderInfo[] };
      const list = Array.isArray(data.providers) ? data.providers : [];
      setProviders(list);
      const currentStillExists = list.find((p) => p.id === selectedProvider);
      if (!currentStillExists) {
        const firstConfigured = list.find((p) => p.configured) ?? list[0];
        if (firstConfigured) {
          setSelectedProvider(firstConfigured.id);
          setSelectedModel(firstConfigured.models[0] ?? '');
        }
      }
    } catch {
      setProviders([]);
    } finally {
      setLoadingProviders(false);
    }
  };

  useEffect(() => {
    void reloadProviders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentProvider = providers.find((p) => p.id === selectedProvider) ?? null;

  const handleSelectProvider = (p: ProviderInfo) => {
    setSelectedProvider(p.id);
    setSelectedModel(p.models[0] ?? '');
    setErrorMsg(null);
  };

  const handleRunAi = async () => {
    if (isPortableOfflineFile) {
      handleRunOfflineAudit();
      return;
    }
    setRunningAi(true);
    setErrorMsg(null);
    setAppliedNote(false);
    try {
      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selectedProvider,
          model: selectedModel || undefined,
          analysisType,
          contextSummary: JSON.stringify(liveContextPayload, null, 2),
          customQuestion: customQuestion.trim() || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || `خطای سرور (${response.status})`);
      }
      setResultText(String(data.analysis ?? ''));
      setResultMeta(
        `${currentProvider?.name ?? selectedProvider} · مدل ${data.model ?? selectedModel}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ارتباط با سرویس‌دهنده هوش مصنوعی برقرار نشد. در صورت قطعی اینترنت از تحلیل مهندسی آفلاین استفاده کنید.'
      );
    } finally {
      setRunningAi(false);
    }
  };

  const handleRunOfflineAudit = () => {
    setErrorMsg(null);
    setAppliedNote(false);
    const report = buildOfflineStoAuditReport(state, filters);
    setResultText(report);
    setResultMeta('موتور تحلیل مهندسی آفلاین (محاسباتی بومی — بدون نیاز به اینترنت)');
  };

  const handleCopy = async () => {
    if (!resultText) return;
    try {
      await navigator.clipboard.writeText(resultText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleApplyNote = () => {
    if (!resultText) return;
    const compact = resultText
      .replace(/^#+\s*/gm, '')
      .replace(/\*\*/g, '')
      .replace(/\n{2,}/g, ' ')
      .replace(/\n/g, ' ')
      .trim()
      .slice(0, 750);
    onApplyToExecutiveNote(compact);
    setAppliedNote(true);
    setTimeout(() => setAppliedNote(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Provider Selection Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                مرکز تحلیل هوشمند چندمدله (بین‌المللی، چینی، داخلی ایران و اینترانت کارخانه)
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              تمام کلیدهای API به‌صورت امن در متغیرهای محیطی سرور مدیریت می‌شوند. در زمان قطعی اینترنت بین‌الملل، می‌توانید به درگاه داخلی، مدل محلی کارخانه یا موتور مهندسی آفلاین سوئیچ کنید.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenAiSettings && (
              <button
                type="button"
                onClick={onOpenAiSettings}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-3 py-2 text-xs font-semibold text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950/70 transition-colors cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                راهنمای تنظیم کلید سرور و تست اتصال
              </button>
            )}
            <button
              type="button"
              onClick={() => void reloadProviders()}
              title="بررسی مجدد وضعیت متغیرهای محیطی سرور"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingProviders ? 'animate-spin' : ''}`} />
              به‌روزرسانی
            </button>
            <button
              type="button"
              onClick={handleRunOfflineAudit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
            >
              <WifiOff className="w-3.5 h-3.5" />
              تحلیل مهندسی آفلاین (بدون اینترنت)
            </button>
          </div>
        </div>

        {loadingProviders ? (
          <div className="py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            در حال بررسی سرویس‌دهندگان هوش مصنوعی متصل به سرور...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {providers.map((p) => {
              const isSelected = p.id === selectedProvider;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectProvider(p)}
                  className={`text-right rounded-xl border p-3.5 transition-all flex flex-col justify-between cursor-pointer ${
                    isSelected
                      ? 'border-blue-600 dark:border-blue-400 bg-blue-50/40 dark:bg-blue-950/30 ring-2 ring-blue-500/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                        {p.offlineResilient ? (
                          <Server className="w-3 h-3 shrink-0" />
                        ) : (
                          <Globe className="w-3 h-3 shrink-0" />
                        )}
                        <span className="truncate">{p.region}</span>
                      </span>
                      <span
                        className={`text-[10px] font-bold shrink-0 ${
                          p.configured
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {p.configured ? 'آماده' : 'تنظیم نشده'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {p.name}
                    </p>
                  </div>
                  <p className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {p.models[0]}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Prompt & Output Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
            تنظیمات تحلیل و پرس‌وجو
          </h3>

          {currentProvider && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  مدل انتخابی ({currentProvider.name})
                </label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                >
                  {currentProvider.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              {!currentProvider.configured && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-[11px] text-amber-800 dark:text-amber-200 space-y-2">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      متغیر محیطی سرور (<span className="font-mono font-semibold">{currentProvider.envHint}</span>) هنوز روی سرور تنظیم نشده است. برای فعال‌سازی سریع، آن را در پنل <span className="font-mono font-semibold">Settings → Secrets</span> یا فایل <span className="font-mono">.env</span> ثبت کنید.
                    </div>
                  </div>
                  {onOpenAiSettings && (
                    <button
                      type="button"
                      onClick={onOpenAiSettings}
                      className="inline-flex items-center gap-1.5 rounded-md bg-amber-700 hover:bg-amber-800 text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      <KeyRound className="w-3 h-3" />
                      مشاهده راهنمای گام‌به‌گام تنظیم کلید و تست اتصال
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Analysis Mode Presets */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              قالب تخصصی تحلیل
            </label>
            <div className="space-y-1.5">
              {ANALYSIS_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setAnalysisType(preset.id)}
                  className={`w-full text-right rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                    analysisType === preset.id
                      ? 'border-blue-600 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {preset.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {preset.description}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Prompt */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              سوال یا دستور اختصاصی (اختیاری)
            </label>
            <textarea
              rows={3}
              value={customQuestion}
              onChange={(e) => setCustomQuestion(e.target.value)}
              placeholder="مثال: سناریوی جبران ۳۳۱ نفر-ساعت عقب‌ماندگی مکانیک در ۴۸ ساعت آینده را پیشنهاد بده..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleRunAi}
              disabled={runningAi}
              className="btn-accent flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {runningAi ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  در حال ارسال به {currentProvider?.name ?? 'مدل'}...
                </>
              ) : (
                <>
                  <Cpu className="w-4 h-4" />
                  اجرای تحلیل با هوش مصنوعی
                </>
              )}
            </button>
          </div>
        </div>

        {/* Output Panel */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                خروجی تحلیل و توصیه‌های اجرایی
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {resultMeta ||
                  `متصل به داده‌های زنده روز ${formatNum(liveContextPayload.dataSheetActiveDay)} (${formatNum(liveContextPayload.dataSheetActualHrs)} نفر-ساعت)`}
              </p>
            </div>
            {resultText && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? 'کپی شد' : 'کپی متن'}
                </button>
                <button
                  type="button"
                  onClick={handleApplyNote}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  {appliedNote ? 'در گزارش مدیرعامل ثبت شد' : 'درج در گزارش PDF مدیرعامل'}
                </button>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">خطا در فراخوانی سرویس‌دهنده هوش مصنوعی</p>
                <p>{errorMsg}</p>
              </div>
            </div>
          )}

          {resultText ? (
            <div className="mt-4 flex-1 overflow-y-auto max-h-[520px] rounded-xl bg-slate-50/70 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
              <SafeFormattedReport content={resultText} />
            </div>
          ) : (
            <div className="mt-4 flex-1 min-h-[320px] rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center p-6">
              <Sparkles className="w-8 h-8 text-slate-300 dark:text-slate-700 mb-3" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                آماده تحلیل داده‌های زنده اورهال زمستان ۱۴۰۵
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 max-w-md leading-6">
                سرویس‌دهنده دلخواه (Gemini، DeepSeek، Qwen، درگاه داخلی ایران یا سرور محلی کارخانه) را انتخاب کرده و روی دکمه اجرا کلیک کنید؛ یا در حالت قطعی اینترنت، تحلیل مهندسی آفلاین را اجرا نمایید.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
