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
import { useI18n } from '../utils/i18n';
import { BrandLogo } from './BrandLogo';
import { DigitalSignatureMark } from './DigitalSignatureBadge';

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

const SafeFormattedReport: React.FC<{ content: string; isEn?: boolean }> = ({ content, isEn }) => {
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
            <div key={idx} className={`flex items-start gap-2 ${isEn ? 'pl-1' : 'pr-1'}`}>
              <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />
              <p className="flex-1">{renderInlineBold(line.replace(/^[-*•]\s+/, ''))}</p>
            </div>
          );
        }
        const numberedMatch = line.match(/^(\d+[.)])\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={idx} className={`flex items-start gap-2 ${isEn ? 'pl-1' : 'pr-1'}`}>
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
  const { lang, isEn, tr } = useI18n();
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

  const analysisPresets = [
    {
      id: 'executive_audit',
      label: tr('ممیزی جامع مدیر اورهال (Executive STO Audit)', 'Executive STO Comprehensive Audit'),
      description: tr(
        'ارزیابی کلان پیشرفت، SPI، مسیر بحرانی و ۳ تصمیم فوری برای مدیرعامل',
        'Macro progress review, SPI, critical path & top 3 CEO decisions'
      ),
    },
    {
      id: 'bottleneck_recovery',
      label: tr('ریشه‌یابی گلوگاه و برنامه جبرانی ۴۸ ساعته', 'Bottleneck Root-Cause & 48h Recovery Plan'),
      description: tr(
        'تحلیل وال‌اسکیل کوره، نسوزکاری، اسکرابرها و Crash Plan شیفت شب',
        'Furnace wall-scale, refractory, scrubbers & night-shift crash plan'
      ),
    },
    {
      id: 'manpower_productivity',
      label: tr('تحلیل نیروی انسانی و بهره‌وری پیمانکاران', 'Manpower & Contractor Productivity Audit'),
      description: tr(
        'نسبت نفر-ساعت به نفر-روز، کمبود نیرو و بازده شیفت‌ها',
        'Hours per person-day, headcount gaps & shift efficiency'
      ),
    },
    {
      id: 'uiux_bi_review',
      label: tr('نقد تخصصی BI، UI/UX و داشبورد', 'BI & Executive Dashboard Review'),
      description: tr(
        'ارزیابی سختگیرانه نمودارها، جریان هماهنگی و پیشنهادهای ارتقا',
        'Critical review of KPIs, coordination gates & visual reporting clarity'
      ),
    },
    {
      id: 'custom',
      label: tr('پرسش و سناریوی اختصاصی (Custom)', 'Custom Engineering Prompt'),
      description: tr(
        'اجرای دقیق دستور دلخواه شما روی داده‌های زنده اورهال ۱۴۰۵',
        'Run your tailored query against live overhaul project data'
      ),
    },
  ];

  const liveContextPayload = useMemo(() => {
    const kpis = computeExecutiveKpis(state, filters);
    const ds = computeDataSheetSnapshot(state.dataSheetRows, undefined, lang);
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
  }, [state, filters, lang]);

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
      if (!res.ok) throw new Error('err');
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
          customQuestion:
            (isEn ? 'Respond in professional English. ' : '') + (customQuestion.trim() || ''),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || `Server error (${response.status})`);
      }
      setResultText(String(data.analysis ?? ''));
      setResultMeta(
        `${currentProvider?.name ?? selectedProvider} · ${tr('مدل', 'Model')} ${data.model ?? selectedModel}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr(
              'ارتباط با سرویس‌دهنده هوش مصنوعی برقرار نشد. در صورت قطعی اینترنت از تحلیل مهندسی آفلاین استفاده کنید.',
              'Failed to connect to AI provider. Use Offline Engineering Audit whenever offline.'
            )
      );
    } finally {
      setRunningAi(false);
    }
  };

  const handleRunOfflineAudit = () => {
    setErrorMsg(null);
    setAppliedNote(false);
    const report = buildOfflineStoAuditReport(state, filters, lang);
    setResultText(report);
    setResultMeta(
      tr(
        'موتور تحلیل مهندسی آفلاین (محاسباتی بومی — بدون نیاز به اینترنت)',
        'Deterministic Offline STO Engineering Engine (Zero-Internet Mode)'
      )
    );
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
          <div className="flex items-start gap-3">
            <BrandLogo framed imgClassName="h-9 w-auto object-contain" />
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  {tr(
                    'مرکز تحلیل هوشمند چندمدله (بین‌المللی، چینی، داخلی ایران و اینترانت کارخانه)',
                    'Multi-Model AI & Offline STO Engineering Diagnostic Hub'
                  )}
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'تمام کلیدهای API به‌صورت امن در متغیرهای محیطی سرور مدیریت می‌شوند. در زمان قطعی اینترنت، به موتور مهندسی آفلاین سوئیچ کنید.',
                  'All API credentials remain strictly server-side. Switch seamlessly to the Deterministic Offline STO Engine anytime.'
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenAiSettings && (
              <button
                type="button"
                onClick={onOpenAiSettings}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-3 py-2 text-xs font-semibold text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950/70 transition-colors cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {tr('راهنمای تنظیم کلید سرور و تست اتصال', 'Server Keys & Diagnostics')}
              </button>
            )}
            <button
              type="button"
              onClick={() => void reloadProviders()}
              title={tr('بررسی مجدد وضعیت متغیرهای محیطی سرور', 'Refresh server provider status')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingProviders ? 'animate-spin' : ''}`} />
              {tr('به‌روزرسانی', 'Refresh')}
            </button>
            <button
              type="button"
              onClick={handleRunOfflineAudit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
            >
              <WifiOff className="w-3.5 h-3.5" />
              {tr('تحلیل مهندسی آفلاین (بدون اینترنت)', 'Run Offline Engineering Audit')}
            </button>
          </div>
        </div>

        {loadingProviders ? (
          <div className="py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            {tr('در حال بررسی سرویس‌دهندگان هوش مصنوعی متصل به سرور...', 'Checking configured AI providers on server...')}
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
                  className={`${isEn ? 'text-left' : 'text-right'} rounded-xl border p-3.5 transition-all flex flex-col justify-between cursor-pointer ${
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
                        {p.configured ? tr('آماده', 'Ready') : tr('تنظیم نشده', 'Not Set')}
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
            {tr('تنظیمات تحلیل و پرس‌وجو', 'Analysis Configuration & Query')}
          </h3>

          {currentProvider && (
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('مدل انتخابی', 'Selected Model')} ({currentProvider.name})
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
                      {tr('متغیر محیطی سرور', 'Server env variable')}{' '}
                      (<span className="font-mono font-semibold">{currentProvider.envHint}</span>){' '}
                      {tr('هنوز روی سرور تنظیم نشده است.', 'is not yet configured on the server.')}
                    </div>
                  </div>
                  {onOpenAiSettings && (
                    <button
                      type="button"
                      onClick={onOpenAiSettings}
                      className="inline-flex items-center gap-1.5 rounded-md bg-amber-700 hover:bg-amber-800 text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    >
                      <KeyRound className="w-3 h-3" />
                      {tr('مشاهده راهنمای تنظیم کلید و تست اتصال', 'View Key Setup & Test Guide')}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Analysis Mode Presets */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {tr('قالب تخصصی تحلیل', 'Diagnostic Preset')}
            </label>
            <div className="space-y-1.5">
              {analysisPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setAnalysisType(preset.id)}
                  className={`w-full ${isEn ? 'text-left' : 'text-right'} rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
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
              {tr('سوال یا دستور اختصاصی (اختیاری)', 'Custom Question or Directive (Optional)')}
            </label>
            <textarea
              rows={3}
              value={customQuestion}
              onChange={(e) => setCustomQuestion(e.target.value)}
              placeholder={tr(
                'مثال: سناریوی جبران ۳۳۱ نفر-ساعت عقب‌ماندگی مکانیک در ۴۸ ساعت آینده را پیشنهاد بده...',
                'Example: Propose a 48-hour recovery plan for Mechanical & Refractory delays...'
              )}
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
                  {tr(`در حال ارسال به ${currentProvider?.name ?? 'مدل'}...`, `Analyzing with ${currentProvider?.name ?? 'AI'}...`)}
                </>
              ) : (
                <>
                  <Cpu className="w-4 h-4" />
                  {tr('اجرای تحلیل با هوش مصنوعی', 'Execute AI Analysis')}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Output Panel */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <BrandLogo framed imgClassName="h-8 w-auto object-contain" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  {tr('خروجی تحلیل و توصیه‌های اجرایی', 'Analysis Output & Executive Recommendations')}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {resultMeta ||
                    tr(
                      `متصل به داده‌های زنده روز ${formatNum(liveContextPayload.dataSheetActiveDay)} (${formatNum(liveContextPayload.dataSheetActualHrs)} نفر-ساعت)`,
                      `Synced to live Day ${formatNum(liveContextPayload.dataSheetActiveDay)} (${formatNum(liveContextPayload.dataSheetActualHrs)} man-hrs)`
                    )}
                </p>
              </div>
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
                  {copied ? tr('کپی شد', 'Copied') : tr('کپی متن', 'Copy')}
                </button>
                <button
                  type="button"
                  onClick={handleApplyNote}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  {appliedNote
                    ? tr('در گزارش مدیرعامل ثبت شد', 'Applied to CEO Report')
                    : tr('درج در گزارش PDF مدیرعامل', 'Insert into CEO PDF Report')}
                </button>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">
                  {tr('خطا در فراخوانی سرویس‌دهنده هوش مصنوعی', 'AI Provider Request Failed')}
                </p>
                <p>{errorMsg}</p>
              </div>
            </div>
          )}

          {resultText ? (
            <div className="mt-4 flex-1 overflow-y-auto max-h-[520px] rounded-xl bg-slate-50/70 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between gap-4">
              <SafeFormattedReport content={resultText} isEn={isEn} />
              <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <BrandLogo imgClassName="h-4 w-auto object-contain" />
                  <span>{tr('مجتمع فولاد غدیر نی‌ریز (NGHSCO) · واحد PERED', 'NGHSCO · PERED Turnaround Analytics')}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span dir="ltr" className="font-semibold">Masoud A.</span>
                  <DigitalSignatureMark size={15} variant="auto" />
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex-1 min-h-[320px] rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center p-6">
              <Sparkles className="w-8 h-8 text-slate-300 dark:text-slate-700 mb-3" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {tr('آماده تحلیل داده‌های زنده اورهال زمستان ۱۴۰۵', 'Ready to Analyze Live Overhaul Execution Data')}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 max-w-md leading-6">
                {tr(
                  'سرویس‌دهنده دلخواه را انتخاب کرده و روی دکمه اجرا کلیک کنید؛ یا از تحلیل مهندسی آفلاین استفاده نمایید.',
                  'Choose any configured model and click Execute AI Analysis, or run the instant Offline Engineering Audit.'
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
