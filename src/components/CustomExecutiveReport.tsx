import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  FileDown,
  Link2,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CustomReportAreaOverride,
  CustomReportChartPointOverride,
  CustomReportConfig,
  CustomReportDisciplineOverride,
  CustomReportExportSections,
  CustomReportKeyActivity,
  CustomReportRiskItem,
  CustomReportUpcomingOverride,
  CustomReportWidgetId,
  Discipline,
  GlobalFilters,
  OverhaulProjectState,
  PlantArea,
} from '../types/overhaul';
import {
  createDefaultCustomReportConfig,
  DEFAULT_WIDGET_ORDER,
  DEFAULT_WIDGET_TITLES,
} from '../data/customReportSeed';
import {
  computeAreaBreakdown,
  computeDataSheetSnapshot,
  computeDisciplineBreakdown,
  computeExecutiveKpis,
  computeSCurveSeries,
  extractHeavyActiveKeyActivities,
  extractUpcomingCriticalAttentionTasks,
  safeDivide,
  type UpcomingAttentionReason,
} from '../utils/analytics';
import { formatNumberFa, formatShortJalaliTick, toPersianDigits } from '../utils/format';
import {
  translateAreaAny,
  translateDisciplineAny,
  translateRiskLabel,
  useI18n,
} from '../utils/i18n';
import { exportMultiPageElementsToA4Pdf, type MultiPagePdfSection } from '../utils/pdfExport';
import { BrandLogo } from './BrandLogo';
import { DigitalSignatureMark } from './DigitalSignatureBadge';

interface CustomExecutiveReportProps {
  state: OverhaulProjectState;
  filters: GlobalFilters;
  onUpdateConfig: (next: CustomReportConfig) => void;
  onOpenMspImport?: () => void;
  onNotify: (msg: string) => void;
}

const DISC_GAUGE_COLORS: Record<string, string> = {
  Instrumentation: '#D97706',
  Refractory: '#2563EB',
  Mechanical: '#1E293B',
  Electrical: '#059669',
};

const DEFAULT_WIDGET_TITLES_EN: Record<CustomReportWidgetId, string> = {
  scurve: 'Overhaul S-Curve Progress (%)',
  disc_gauges: 'Discipline Actual Progress (%)',
  daily_variance: 'Daily Schedule Variance (%)',
  disc_volume: 'Executed Man-Hours by Discipline',
  area_bars: 'Area Man-Hours (Completed vs Total Forecast)',
  risks_donut: 'Daily Risks & Bottlenecks',
  key_activities: 'Key Overhaul Activities',
};

function getActivityProgressCellStyle(pct: number): React.CSSProperties {
  if (pct >= 95) return { backgroundColor: '#10B981', color: '#FFFFFF' };
  if (pct >= 60) return { backgroundColor: '#6EE7B7', color: '#064E3B' };
  if (pct >= 25) return { backgroundColor: '#A7F3D0', color: '#065F46' };
  if (pct >= 8) return { backgroundColor: '#D1FAE5', color: '#065F46' };
  if (pct > 0) return { backgroundColor: '#ECFDF5', color: '#334155' };
  return { backgroundColor: '#F1F5F9', color: '#64748B' };
}

export const CustomExecutiveReport: React.FC<CustomExecutiveReportProps> = ({
  state,
  filters,
  onUpdateConfig,
  onOpenMspImport,
  onNotify,
}) => {
  const { lang, isEn, dir, tr } = useI18n();
  const sheetRef = useRef<HTMLDivElement>(null);
  const upcomingPrintRef = useRef<HTMLElement>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [taskSearchQuery, setTaskSearchQuery] = useState('');
  const [keyActivityCount, setKeyActivityCount] = useState<5 | 10>(10);
  const [aiKeyLoading, setAiKeyLoading] = useState(false);
  const [aiCriticalLoading, setAiCriticalLoading] = useState(false);
  const [aiErrorMsg, setAiErrorMsg] = useState('');
  const [aiCriticalResult, setAiCriticalResult] = useState<{
    summary: string;
    items: Array<{
      wbs: string;
      title: string;
      urgency: string;
      riskReason: string;
      recommendedAction: string;
      owner: string;
    }>;
  } | null>(null);
  const [editorTab, setEditorTab] = useState<
    'general' | 'widgets' | 'activities' | 'risks' | 'metrics' | 'upcoming'
  >('general');

  const config: CustomReportConfig =
    state.customReportConfig ?? createDefaultCustomReportConfig(state.startDateJalali);

  const liveScopeFilters = useMemo<GlobalFilters>(
    () => ({ reportDay: filters.reportDay, discipline: 'ALL', area: 'ALL' }),
    [filters.reportDay]
  );

  const liveKpis = useMemo(
    () => computeExecutiveKpis(state, liveScopeFilters),
    [state, liveScopeFilters]
  );
  const liveDiscBreakdown = useMemo(
    () => computeDisciplineBreakdown(state, liveScopeFilters),
    [state, liveScopeFilters]
  );
  const liveAreaBreakdown = useMemo(
    () => computeAreaBreakdown(state, liveScopeFilters),
    [state, liveScopeFilters]
  );
  const liveSCurve = useMemo(
    () => computeSCurveSeries(state, liveScopeFilters),
    [state, liveScopeFilters]
  );

  const latestRecordedSnap = useMemo(
    () => computeDataSheetSnapshot(state.dataSheetRows),
    [state.dataSheetRows]
  );

  const targetSnapDay =
    filters.reportDay <= latestRecordedSnap.activeDay
      ? filters.reportDay
      : latestRecordedSnap.activeDay;

  const dsSnap = useMemo(
    () => computeDataSheetSnapshot(state.dataSheetRows, targetSnapDay, lang),
    [state.dataSheetRows, targetSnapDay, lang]
  );

  const activeDayRow = useMemo(
    () =>
      state.dataSheetRows.find((r) => r.day === filters.reportDay) ??
      state.dataSheetRows.find((r) => r.day === targetSnapDay) ??
      state.dataSheetRows.find((r) => r.day === dsSnap.activeDay) ??
      state.dataSheetRows[0],
    [state.dataSheetRows, filters.reportDay, targetSnapDay, dsSnap.activeDay]
  );

  const isLive = config.dataSourceMode === 'live_sync';
  const exportSections: CustomReportExportSections = {
    includeMainSheet: config.exportSections?.includeMainSheet ?? true,
    includeUpcomingAttention: config.exportSections?.includeUpcomingAttention ?? true,
    includeAiLookahead: config.exportSections?.includeAiLookahead ?? true,
  };

  const liveHeaderDateText =
    state.dailyProgress.find((d) => d.day === filters.reportDay)?.dateJalali ??
    activeDayRow?.dateJalali ??
    dsSnap.activeDateJalali;

  const headerDateText = isLive ? liveHeaderDateText : config.reportDateText;

  // In live_sync mode, guarantee 100% numeric parity with Executive Command (computeExecutiveKpis)
  const overallPct = isLive ? liveKpis.actualProgressPct : config.manualOverhaulPct;
  const plannedPct = isLive
    ? liveKpis.plannedProgressPct
    : config.manualPlannedPct ?? liveKpis.plannedProgressPct;
  const variancePct = isLive
    ? liveKpis.variancePct
    : config.manualVariancePct ??
      Math.round((overallPct - plannedPct) * 10) / 10;
  const cumulativeHours = isLive
    ? Math.round(liveKpis.totalActualHours)
    : config.manualCumulativeHours;
  const tempMax = isLive ? liveKpis.tempMax : config.manualTempMax;
  const tempMin = isLive ? liveKpis.tempMin : config.manualTempMin;

  // Live baseline data used both for live display and as default seed when entering Manual Override mode
  const liveDisciplineDefaults = useMemo<CustomReportDisciplineOverride[]>(() => {
    const orderKeys = ['Electrical', 'Mechanical', 'Refractory', 'Instrumentation'] as const;
    return orderKeys.map((key) => {
      const foundLive = liveDiscBreakdown.find((d) => d.key === key);
      return {
        key,
        actualPct: Math.round((foundLive?.actualPct ?? 0) * 10) / 10,
        actualHrs: Math.round(foundLive?.actualHours ?? 0),
        planHrs: Math.round(foundLive?.baselineHours ?? 0),
      };
    });
  }, [liveDiscBreakdown]);

  // Discipline values (ordered visually right-to-left in FA, left-to-right in EN)
  const disciplineCards = useMemo(() => {
    const orderKeys = ['Electrical', 'Mechanical', 'Refractory', 'Instrumentation'] as const;
    return orderKeys.map((key) => {
      const source = isLive
        ? liveDisciplineDefaults.find((d) => d.key === key)
        : config.manualDisciplines?.find((d) => d.key === key) ??
          liveDisciplineDefaults.find((d) => d.key === key);
      return {
        key,
        displayLabel: translateDisciplineAny(key, lang),
        actualPct: Math.round((source?.actualPct ?? 0) * 10) / 10,
        actualHrs: Math.round(source?.actualHrs ?? 0),
        planHrs: Math.round(source?.planHrs ?? 0),
        color: DISC_GAUGE_COLORS[key] ?? '#059669',
      };
    });
  }, [isLive, liveDisciplineDefaults, config.manualDisciplines, lang]);

  const liveAreaDefaults = useMemo<CustomReportAreaOverride[]>(() => {
    const orderKeys = ['Core', 'Utility', 'MHU'] as const;
    return orderKeys.map((key) => {
      const foundLive = liveAreaBreakdown.find((a) => a.key === key);
      const actualHrs = Math.round(foundLive?.actualHours ?? 0);
      const forecastTotalHrs = Math.max(actualHrs, Math.round(foundLive?.baselineHours ?? 0));
      return { key, actualHrs, forecastTotalHrs };
    });
  }, [liveAreaBreakdown]);

  // Two-part Area progress bars: outer hollow track = 100% forecasted total volume (baselineHours),
  // inner filled green bar = actualPct% completed of that area's forecasted volume.
  const areaBars = useMemo(() => {
    const orderKeys = ['Core', 'Utility', 'MHU'] as const;
    return orderKeys.map((key) => {
      const source = isLive
        ? liveAreaDefaults.find((a) => a.key === key)
        : config.manualAreas?.find((a) => a.key === key) ??
          liveAreaDefaults.find((a) => a.key === key);
      const actualHrs = Math.max(0, Math.round(source?.actualHrs ?? 0));
      const forecastTotalHrs = Math.max(actualHrs, Math.round(source?.forecastTotalHrs ?? 0));
      const exactPct =
        forecastTotalHrs > 0
          ? Math.max(0, Math.min(100, safeDivide(actualHrs * 100, forecastTotalHrs, 1)))
          : 0;
      const pctRound = Math.round(exactPct * 10) / 10;
      const remainingHrs = Math.max(0, forecastTotalHrs - actualHrs);
      return {
        key,
        displayLabel: translateAreaAny(key, lang, true),
        actualHrs,
        forecastTotalHrs,
        remainingHrs,
        exactPct,
        pctRound,
      };
    });
  }, [isLive, liveAreaDefaults, config.manualAreas, lang]);

  // S-Curve & Daily Variance points aligned with Executive Command in live_sync mode
  const liveChartDefaults = useMemo<CustomReportChartPointOverride[]>(() => {
    if (liveSCurve.length > 0) {
      return liveSCurve.map((pt) => {
        const variance =
          pt.actualPct !== null
            ? Math.round((pt.actualPct - pt.baselinePct) * 10) / 10
            : null;
        return {
          day: pt.day,
          dateJalali: pt.dateJalali,
          planPct: Math.round(pt.baselinePct * 10) / 10,
          actualPct: pt.actualPct !== null ? Math.round(pt.actualPct * 10) / 10 : null,
          variance,
        };
      });
    }
    const activeCutoff = Math.max(targetSnapDay, 1);
    return state.dataSheetRows.map((row) => {
      const planPct = Math.round((row.overhaulPlanPct ?? 0) * 10) / 10;
      const actualPct =
        row.overhaulActualPct !== null && row.day <= activeCutoff
          ? Math.round(row.overhaulActualPct * 10) / 10
          : null;
      const variance = actualPct !== null ? Math.round((actualPct - planPct) * 10) / 10 : null;
      return {
        day: row.day,
        dateJalali: row.dateJalali,
        planPct,
        actualPct,
        variance,
      };
    });
  }, [liveSCurve, state.dataSheetRows, targetSnapDay]);

  const chartRows = useMemo(() => {
    const source = isLive
      ? liveChartDefaults
      : config.manualChartPoints && config.manualChartPoints.length > 0
      ? config.manualChartPoints
      : liveChartDefaults;
    return source.map((pt) => ({
      day: pt.day,
      dateJalali: pt.dateJalali,
      shortTick: formatShortJalaliTick(pt.dateJalali, pt.day),
      planPct: Math.round(pt.planPct),
      actualPct: pt.actualPct !== null ? Math.round(pt.actualPct) : null,
      variance: pt.variance !== null ? Math.round(pt.variance * 10) / 10 : null,
    }));
  }, [isLive, liveChartDefaults, config.manualChartPoints]);

  const upcomingCriticalItems = useMemo(
    () => extractUpcomingCriticalAttentionTasks(state.tasks, filters.reportDay, 4, 15),
    [state.tasks, filters.reportDay]
  );

  const reasonLabelMap: Record<UpcomingAttentionReason, { fa: string; en: string; cls: string }> = {
    critical_overdue: {
      fa: 'بحرانی معوق',
      en: 'Critical Overdue',
      cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
    },
    critical_active: {
      fa: 'مسیر بحرانی فعال',
      en: 'Critical Active',
      cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
    },
    critical_upcoming: {
      fa: 'شروع بحرانی پیش‌رو',
      en: 'Critical Upcoming',
      cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
    },
    feeds_critical_path: {
      fa: 'پیش‌نیاز مسیر بحرانی',
      en: 'Feeds Critical Path',
      cls: 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950 dark:text-fuchsia-200',
    },
    near_critical_low_float: {
      fa: 'در آستانه بحرانی (شناوری کم)',
      en: 'Near-Critical (Low Float)',
      cls: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
    },
    near_critical_deadline: {
      fa: 'نزدیک به سررسید',
      en: 'Near Deadline',
      cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
    },
    schedule_slippage: {
      fa: 'انحراف منفی برنامه',
      en: 'Schedule Slippage',
      cls: 'bg-orange-50 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300',
    },
    heavy_upcoming_start: {
      fa: 'آغاز حجیم پیش‌رو',
      en: 'Heavy Upcoming Start',
      cls: 'bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
    },
  };

  const liveUpcomingDefaults = useMemo<CustomReportUpcomingOverride[]>(
    () =>
      upcomingCriticalItems.map((it) => ({
        id: it.id,
        wbs: it.wbs,
        taskName: it.taskName,
        discipline: it.discipline,
        area: it.area,
        remainingHours: it.remainingHours,
        baselineWork: it.baselineWork,
        percentComplete: it.percentComplete,
        plannedPercent: it.plannedPercent,
        finishDateStr: it.finishDateStr,
        statusLabel: isEn ? reasonLabelMap[it.reason].en : reasonLabelMap[it.reason].fa,
        totalSlackHours: it.totalSlackHours,
        feedsCriticalCount: it.feedsCriticalCount,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [upcomingCriticalItems, isEn]
  );

  const manualUpcomingList: CustomReportUpcomingOverride[] =
    config.manualUpcomingItems && config.manualUpcomingItems.length > 0
      ? config.manualUpcomingItems
      : liveUpcomingDefaults;

  const taskMap = useMemo(() => new Map(state.tasks.map((t) => [t.id, t])), [state.tasks]);

  const filteredMspTasks = useMemo(() => {
    const q = taskSearchQuery.trim().toLowerCase();
    const list = q
      ? state.tasks.filter((t) => `${t.wbs} ${t.taskName}`.toLowerCase().includes(q))
      : state.tasks;
    return list.slice(0, 80);
  }, [state.tasks, taskSearchQuery]);

  const riskSumPct = useMemo(
    () => config.dailyRisks.reduce((s, r) => s + Math.max(0, r.sharePct), 0),
    [config.dailyRisks]
  );

  const resolvedActivities = useMemo(
    () =>
      config.keyActivities.map((act) => {
        if (isLive && act.linkedTaskId) {
          const linked = taskMap.get(act.linkedTaskId);
          if (linked) {
            return { ...act, progressPct: Math.round(linked.percentComplete * 10) / 10 };
          }
        }
        return act;
      }),
    [config.keyActivities, isLive, taskMap]
  );

  const patchConfig = (patch: Partial<CustomReportConfig>) => {
    onUpdateConfig({ ...config, ...patch });
  };

  const patchExportSections = (patch: Partial<CustomReportExportSections>) => {
    patchConfig({
      exportSections: {
        ...exportSections,
        ...patch,
      },
    });
  };

  const seedManualOverridesFromLive = (force = false) => {
    const nextPatch: Partial<CustomReportConfig> = {
      dataSourceMode: 'custom_override',
      reportDateText: force ? liveHeaderDateText : config.reportDateText || liveHeaderDateText,
      manualOverhaulPct: liveKpis.actualProgressPct,
      manualPlannedPct: liveKpis.plannedProgressPct,
      manualVariancePct: liveKpis.variancePct,
      manualCumulativeHours: Math.round(liveKpis.totalActualHours),
      manualTempMax: liveKpis.tempMax,
      manualTempMin: liveKpis.tempMin,
      manualDisciplines: liveDisciplineDefaults.map((d) => ({ ...d })),
      manualAreas: liveAreaDefaults.map((a) => ({ ...a })),
      manualChartPoints: liveChartDefaults.map((p) => ({ ...p })),
      manualUpcomingItems: liveUpcomingDefaults.map((u) => ({ ...u })),
    };
    if (force || config.keyActivities.length === 0) {
      const liveResolvedActivities = config.keyActivities.map((act) => {
        if (act.linkedTaskId) {
          const linked = taskMap.get(act.linkedTaskId);
          if (linked) {
            return { ...act, progressPct: Math.round(linked.percentComplete * 10) / 10 };
          }
        }
        return act;
      });
      nextPatch.keyActivities = liveResolvedActivities;
    }
    patchConfig(nextPatch);
  };

  const handleEnterManualMode = () => {
    if (!isLive) return;
    seedManualOverridesFromLive(true);
    onNotify(
      tr(
        'مقادیر زنده فعلی پروژه در حالت «ویرایش عددی دستی» کپی شد؛ اکنون می‌توانید هر عددی را ویرایش کنید.',
        'Current live project data copied into Manual Override mode — edit any value freely.'
      )
    );
  };

  const handleToggleWidget = (id: CustomReportWidgetId) => {
    patchConfig({
      visibleWidgets: {
        ...config.visibleWidgets,
        [id]: !config.visibleWidgets[id],
      },
    });
  };

  const handleMoveWidget = (id: CustomReportWidgetId, dir: -1 | 1) => {
    const idx = config.widgetOrder.indexOf(id);
    if (idx < 0) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= config.widgetOrder.length) return;
    const nextOrder = [...config.widgetOrder];
    const tmp = nextOrder[idx];
    nextOrder[idx] = nextOrder[swapIdx];
    nextOrder[swapIdx] = tmp;
    patchConfig({ widgetOrder: nextOrder });
  };

  const handleUpdateWidgetTitle = (id: CustomReportWidgetId, title: string) => {
    patchConfig({
      widgetTitles: {
        ...config.widgetTitles,
        [id]: title,
      },
    });
  };

  const handleAddActivity = () => {
    const next: CustomReportKeyActivity = {
      id: `KA-${Date.now().toString().slice(-4)}`,
      title: tr('فعالیت کلیدی جدید', 'New Key Activity'),
      progressPct: 0,
    };
    patchConfig({ keyActivities: [...config.keyActivities, next] });
  };

  const handleUpdateActivity = (id: string, patch: Partial<CustomReportKeyActivity>) => {
    patchConfig({
      keyActivities: config.keyActivities.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    });
  };

  const handleMoveActivity = (id: string, dir: -1 | 1) => {
    const idx = config.keyActivities.findIndex((a) => a.id === id);
    if (idx < 0) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= config.keyActivities.length) return;
    const next = [...config.keyActivities];
    const tmp = next[idx];
    next[idx] = next[swapIdx];
    next[swapIdx] = tmp;
    patchConfig({ keyActivities: next });
  };

  const handleDeleteActivity = (id: string) => {
    patchConfig({ keyActivities: config.keyActivities.filter((a) => a.id !== id) });
  };

  const handleAutoExtractKeyActivities = (countOverride?: 5 | 10) => {
    const limit = countOverride ?? keyActivityCount;
    setAiErrorMsg('');
    const extracted = extractHeavyActiveKeyActivities(state.tasks, filters.reportDay, limit).map(
      (item) => ({
        id: item.id,
        title: item.title,
        progressPct: item.progressPct,
        linkedTaskId: item.linkedTaskId,
      })
    );
    if (extracted.length === 0) {
      onNotify(
        tr('هیچ فعالیت فعالی برای استخراج یافت نشد.', 'No active work packages found to extract.')
      );
      return;
    }
    patchConfig({ keyActivities: extracted });
    onNotify(
      tr(
        `${toPersianDigits(extracted.length)} فعالیت کلیدی و سنگین در حال اجرا از برنامه MSP استخراج شد.`,
        `Extracted ${extracted.length} heavy active key activities from MSP schedule.`
      )
    );
  };

  const handleAiExtractKeyActivities = async (countOverride?: 5 | 10) => {
    const limit = countOverride ?? keyActivityCount;
    setAiErrorMsg('');
    setAiKeyLoading(true);
    try {
      const candidatePool = extractHeavyActiveKeyActivities(state.tasks, filters.reportDay, 32).map(
        (c) => ({
          linkedTaskId: c.linkedTaskId,
          wbs: c.wbs,
          title: c.title,
          baselineWorkHours: c.baselineWork,
          actualWorkHours: c.actualWork,
          progressPct: c.progressPct,
          critical: c.critical,
          discipline: c.discipline,
          area: c.area,
          isInProgress: c.isInProgress,
        })
      );
      const res = await fetch('/api/ai/overhaul-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'key_activities',
          targetCount: limit,
          lang,
          currentReportDay: filters.reportDay,
          reportDateJalali: headerDateText,
          candidates: candidatePool,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        activities?: Array<{
          linkedTaskId: string;
          title: string;
          progressPct: number;
          reason: string;
        }>;
      };
      if (!res.ok || !json.activities?.length) {
        const msg =
          json.error ||
          tr('خطا در دریافت تحلیل هوشمند از Gemini API.', 'Failed to retrieve AI insights.');
        setAiErrorMsg(msg);
        onNotify(msg);
        return;
      }
      const nextList: CustomReportKeyActivity[] = json.activities.slice(0, limit).map((a, idx) => {
        const linked = taskMap.get(a.linkedTaskId);
        return {
          id: `ka-ai-${idx + 1}-${a.linkedTaskId}`,
          title: a.title || linked?.taskName || '',
          progressPct:
            linked !== undefined
              ? Math.round(linked.percentComplete * 10) / 10
              : Math.round((Number(a.progressPct) || 0) * 10) / 10,
          linkedTaskId: linked ? linked.id : a.linkedTaskId,
        };
      });
      patchConfig({ keyActivities: nextList });
      onNotify(
        tr(
          `${toPersianDigits(nextList.length)} فعالیت کلیدی توسط هوش مصنوعی انتخاب و جایگزین شد.`,
          `AI selected ${nextList.length} executive key activities.`
        )
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : tr('ارتباط با سرویس هوش مصنوعی برقرار نشد.', 'Failed to connect to AI service.');
      setAiErrorMsg(msg);
      onNotify(msg);
    } finally {
      setAiKeyLoading(false);
    }
  };

  const handleAiAnalyzeUpcomingCritical = async () => {
    setAiErrorMsg('');
    setAiCriticalLoading(true);
    try {
      const candidates = upcomingCriticalItems.map((it) => ({
        wbs: it.wbs,
        taskName: it.taskName,
        discipline: it.discipline,
        area: it.area,
        baselineWorkHours: it.baselineWork,
        remainingHours: it.remainingHours,
        percentComplete: it.percentComplete,
        plannedPercent: it.plannedPercent,
        variancePct: it.variancePct,
        startDay: it.startDay,
        finishDay: it.finishDay,
        finishDateJalali: it.finishDateStr,
        critical: it.critical,
        reason: it.reason,
        responsible: it.responsible,
      }));
      const res = await fetch('/api/ai/overhaul-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'upcoming_critical',
          lang,
          currentReportDay: filters.reportDay,
          reportDateJalali: headerDateText,
          candidates,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        summary?: string;
        items?: Array<{
          wbs: string;
          title: string;
          urgency: string;
          riskReason: string;
          recommendedAction: string;
          owner: string;
        }>;
      };
      if (!res.ok) {
        const msg =
          json.error ||
          tr('خطا در تحلیل هوشمند موارد آتی.', 'Failed to run upcoming critical AI analysis.');
        setAiErrorMsg(msg);
        onNotify(msg);
        return;
      }
      setAiCriticalResult({
        summary: json.summary ?? '',
        items: Array.isArray(json.items) ? json.items : [],
      });
      onNotify(
        tr(
          'تحلیل هوشمند فعالیت‌های بحرانی روزهای آتی آماده شد.',
          'AI lookahead critical path analysis completed.'
        )
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : tr('ارتباط با سرور هوش مصنوعی برقرار نشد.', 'Failed to contact AI server.');
      setAiErrorMsg(msg);
      onNotify(msg);
    } finally {
      setAiCriticalLoading(false);
    }
  };

  const handleAddRisk = () => {
    const next: CustomReportRiskItem = {
      id: `RK-${Date.now().toString().slice(-4)}`,
      label: tr('ریسک یا گلوگاه جدید اجرایی', 'New Execution Risk / Bottleneck'),
      sharePct: 10,
      color: '#16A34A',
    };
    patchConfig({ dailyRisks: [...config.dailyRisks, next] });
  };

  const handleUpdateRisk = (id: string, patch: Partial<CustomReportRiskItem>) => {
    patchConfig({
      dailyRisks: config.dailyRisks.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const handleDeleteRisk = (id: string) => {
    patchConfig({ dailyRisks: config.dailyRisks.filter((r) => r.id !== id) });
  };

  const handleNormalizeRisks = () => {
    if (riskSumPct <= 0 || config.dailyRisks.length === 0) return;
    let remaining = 100;
    const normalized = config.dailyRisks.map((rk, idx) => {
      if (idx === config.dailyRisks.length - 1) {
        return { ...rk, sharePct: Math.max(0, remaining) };
      }
      const share = Math.round((Math.max(0, rk.sharePct) / riskSumPct) * 100);
      remaining -= share;
      return { ...rk, sharePct: share };
    });
    patchConfig({ dailyRisks: normalized });
    onNotify(
      tr(
        'درصدهای ریسک‌ها به‌صورت دقیق روی جمع ۱۰۰٪ تراز شد.',
        'Risk share percentages normalized to exactly 100%.'
      )
    );
  };

  const handleResetDefault = () => {
    onUpdateConfig(createDefaultCustomReportConfig(dsSnap.activeDateJalali || '1405/09/20'));
    onNotify(
      tr(
        'قالب گزارش سفارشی به چیدمان استاندارد PDF بازگردانی شد.',
        'Custom report template restored to standard PDF layout.'
      )
    );
  };

  const handleDownloadPdf = async () => {
    const sections: MultiPagePdfSection[] = [];
    if (exportSections.includeMainSheet && sheetRef.current) {
      sections.push({ element: sheetRef.current, fitSinglePage: true });
    }
    if (exportSections.includeUpcomingAttention && upcomingPrintRef.current) {
      sections.push({
        element: upcomingPrintRef.current,
        fitSinglePage: false,
        avoidBreakSelector: '[data-pdf-row]',
      });
    }
    if (sections.length === 0) {
      onNotify(
        tr(
          'لطفاً حداقل یک بخش را برای خروجی PDF انتخاب کنید.',
          'Please select at least one section to export as PDF.'
        )
      );
      return;
    }
    setPdfLoading(true);
    try {
      const fn = await exportMultiPageElementsToA4Pdf(sections, {
        fileName: `NGHSCO_Daily_Report_${headerDateText.replace(/\//g, '.')}.pdf`,
        orientation: 'landscape',
      });
      onNotify(
        tr(
          `فایل PDF گزارش روزانه (${fn}) با ${toPersianDigits(sections.length)} بخش با موفقیت دانلود شد.`,
          `Daily report PDF (${fn}) generated with ${sections.length} section(s).`
        )
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? tr(`خطا در خروجی PDF: ${err.message}`, `PDF export error: ${err.message}`)
          : tr(
              'خطا در تولید PDF؛ می‌توانید از دکمه چاپ مرورگر استفاده کنید.',
              'Failed to generate PDF; please use Browser Print.'
            )
      );
    } finally {
      setPdfLoading(false);
    }
  };

  const handleBrowserPrint = () => {
    const styleId = 'dynamic-print-page-orientation';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = '@page { size: A4 landscape; margin: 6mm; }';
    window.print();
  };

  // --- SVG Chart Renderers (Balanced Proportions & Harmonized Palette) ---
  const renderSCurveSvg = () => {
    const w = 600;
    const h = 236;
    const padL = 34;
    const padR = 16;
    const padT = 22;
    const padB = 50;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const n = Math.max(2, chartRows.length);

    const xOf = (i: number) => padL + (i / (n - 1)) * plotW;
    const yOf = (pct: number) => padT + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

    const planPts = chartRows.map((r, i) => `${xOf(i).toFixed(1)},${yOf(r.planPct).toFixed(1)}`).join(' ');
    const actualEntries = chartRows
      .map((r, i) => (r.actualPct !== null ? { x: xOf(i), y: yOf(r.actualPct), r } : null))
      .filter((item): item is NonNullable<typeof item> => item !== null);
    const actualPts = actualEntries.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const actualAreaPts =
      actualEntries.length >= 2
        ? `${actualEntries[0].x.toFixed(1)},${yOf(0).toFixed(1)} ${actualPts} ${actualEntries[
            actualEntries.length - 1
          ].x.toFixed(1)},${yOf(0).toFixed(1)}`
        : '';

    const accentGreen = config.accentGreenColor || '#059669';

    return (
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label={tr('نمودار S-Curve اورهال', 'Overhaul S-Curve Chart')}
      >
        {[0, 25, 50, 75, 100].map((pct) => (
          <g key={`grid-${pct}`}>
            <line
              x1={padL}
              x2={w - padR}
              y1={yOf(pct)}
              y2={yOf(pct)}
              stroke={pct === 0 ? '#CBD5E1' : '#E2E8F0'}
              strokeWidth={pct === 0 ? '1.2' : '1'}
              strokeDasharray={pct === 0 ? undefined : '3 3'}
            />
            <text
              x={padL - 5}
              y={yOf(pct) + 3}
              fontSize="8.5"
              fontWeight="600"
              fill="#64748B"
              textAnchor="end"
            >
              {pct}%
            </text>
          </g>
        ))}

        {actualAreaPts && <polygon points={actualAreaPts} fill="#0F172A" fillOpacity="0.06" />}

        <polyline
          fill="none"
          stroke={accentGreen}
          strokeWidth="2.8"
          strokeLinejoin="round"
          points={planPts}
        />
        {chartRows.map((r, i) => {
          const x = xOf(i);
          const y = yOf(r.planPct);
          const closeToActual = r.actualPct !== null && Math.abs(r.planPct - r.actualPct) <= 5;
          const labelY = closeToActual && r.planPct <= r.actualPct! ? y - 11 : y - 8;
          return (
            <g key={`plan-${r.day}`}>
              <title>
                {tr(
                  `روز ${r.day} (${r.dateJalali}) — برنامه: ${r.planPct}%`,
                  `Day ${r.day} (${r.dateJalali}) — Plan: ${r.planPct}%`
                )}
              </title>
              <rect x={x - 2.8} y={y - 2.8} width="5.6" height="5.6" rx="1" fill={accentGreen} />
              <text
                x={x}
                y={labelY}
                fontSize="8.5"
                fontWeight="700"
                fill="#065F46"
                stroke="#FFFFFF"
                strokeWidth="3"
                paintOrder="stroke"
                strokeLinejoin="round"
                textAnchor="middle"
              >
                {r.planPct}
              </text>
            </g>
          );
        })}

        {actualPts && (
          <polyline fill="none" stroke="#0F172A" strokeWidth="2.6" strokeLinejoin="round" points={actualPts} />
        )}
        {chartRows.map((r, i) => {
          if (r.actualPct === null) return null;
          const x = xOf(i);
          const y = yOf(r.actualPct);
          const labelY = r.actualPct <= r.planPct ? y + 13 : y - 10;
          return (
            <g key={`act-${r.day}`}>
              <title>
                {tr(
                  `روز ${r.day} (${r.dateJalali}) — واقعی: ${r.actualPct}% (انحراف: ${r.variance ?? 0}%)`,
                  `Day ${r.day} (${r.dateJalali}) — Actual: ${r.actualPct}% (Var: ${r.variance ?? 0}%)`
                )}
              </title>
              <polygon
                points={`${x},${y - 4.2} ${x + 4.2},${y} ${x},${y + 4.2} ${x - 4.2},${y}`}
                fill="#0F172A"
              />
              <text
                x={x}
                y={labelY}
                fontSize="9"
                fontWeight="800"
                fill="#DC2626"
                stroke="#FFFFFF"
                strokeWidth="3.2"
                paintOrder="stroke"
                strokeLinejoin="round"
                textAnchor="middle"
              >
                {r.actualPct}
              </text>
            </g>
          );
        })}

        {chartRows.map((r, i) => {
          const x = xOf(i);
          const y = h - 16;
          return (
            <text
              key={`tick-${r.day}`}
              x={x}
              y={y}
              fontSize="8.2"
              fill="#64748B"
              textAnchor="end"
              transform={`rotate(-40 ${x} ${y})`}
            >
              {r.shortTick}
            </text>
          );
        })}

        <g transform={`translate(${padL + 8}, ${padT + 4})`}>
          <rect
            x="-4"
            y="-4"
            width="148"
            height="38"
            rx="5"
            fill="#FFFFFF"
            fillOpacity="0.92"
            stroke="#E2E8F0"
            strokeWidth="1"
          />
          <line x1="4" y1="7" x2="24" y2="7" stroke={accentGreen} strokeWidth="2.5" />
          <rect x="11.5" y="4.5" width="5" height="5" rx="1" fill={accentGreen} />
          <text x="30" y="10" fontSize="9.2" fill="#0F172A" fontWeight="700">
            {tr('برنامه مبنا (%)', 'Overhaul Plan %')}
          </text>

          <line x1="4" y1="23" x2="24" y2="23" stroke="#0F172A" strokeWidth="2.5" />
          <polygon points="14,20 17,23 14,26 11,23" fill="#0F172A" />
          <text x="30" y="26" fontSize="9.2" fill="#0F172A" fontWeight="700">
            {tr('پیشرفت واقعی (%)', 'Overhaul Actual %')}
          </text>
        </g>
      </svg>
    );
  };

  const renderSegmentedGauge = (
    pct: number,
    color: string,
    label: string,
    actualHrs: number,
    planHrs: number
  ) => {
    const totalTicks = 32;
    const filledTicks = Math.round((Math.max(0, Math.min(100, pct)) / 100) * totalTicks);
    const cx = 46;
    const cy = 46;
    const rInner = 27;
    const rOuter = 39;

    return (
      <div
        key={label}
        className="flex flex-col items-center rounded-md bg-slate-50/70 border border-slate-100 py-1.5 px-1"
        title={`${label}: ${pct}% (${actualHrs} / ${planHrs} ${tr('نفرساعت', 'hrs')})`}
      >
        <svg width="86" height="86" viewBox="0 0 92 92">
          {Array.from({ length: totalTicks }, (_, idx) => {
            const angleDeg = -90 + (idx / totalTicks) * 360;
            const rad = (angleDeg * Math.PI) / 180;
            const x1 = cx + rInner * Math.cos(rad);
            const y1 = cy + rInner * Math.sin(rad);
            const x2 = cx + rOuter * Math.cos(rad);
            const y2 = cy + rOuter * Math.sin(rad);
            const isFilled = idx < filledTicks;
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isFilled ? color : '#E2E8F0'}
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            );
          })}
          <text
            x={cx}
            y={cy + 5}
            textAnchor="middle"
            fontSize="14.5"
            fontWeight="800"
            fill={color}
          >
            {pct}%
          </text>
        </svg>
        <div className="text-[11.5px] font-extrabold mt-0.5 text-center leading-tight" style={{ color }}>
          {label}
        </div>
        <div className="text-[9.5px] font-semibold text-slate-500 tabular-nums mt-0.5">
          {formatNumberFa(actualHrs)} {tr('ساعت', 'hrs')}
        </div>
      </div>
    );
  };

  const renderDailyVarianceSvg = () => {
    const w = 560;
    const h = 194;
    const padL = 22;
    const padR = 16;
    const padT = 24;
    const padB = 56;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const n = Math.max(2, chartRows.length);
    const colW = plotW / n;

    const maxPos = Math.max(
      0,
      ...chartRows.map((r) => (r.variance !== null && r.variance > 0 ? r.variance : 0))
    );
    const maxNeg = Math.max(
      0,
      ...chartRows.map((r) => (r.variance !== null && r.variance < 0 ? Math.abs(r.variance) : 0))
    );
    const posHead = Math.max(maxPos, maxNeg * 0.25, 2);
    const negHead = Math.max(maxNeg, maxPos * 0.25, 2);
    const totalSpan = posHead + negHead;
    const zeroY = padT + plotH * (posHead / totalSpan);
    const scalePos = (zeroY - padT) / posHead;
    const scaleNeg = (padT + plotH - zeroY) / negHead;
    const tickY = h - 22;

    return (
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label={tr('درصد انحراف از برنامه روزانه', 'Daily Schedule Variance %')}
      >
        {/* Top positive / negative faint bands */}
        <rect x={padL} y={padT} width={plotW} height={zeroY - padT} fill="#F0FDF4" fillOpacity="0.45" rx="2" />
        <rect
          x={padL}
          y={zeroY}
          width={plotW}
          height={padT + plotH - zeroY}
          fill="#FEF2F2"
          fillOpacity="0.45"
          rx="2"
        />
        <line x1={padL} x2={w - padR} y1={zeroY} y2={zeroY} stroke="#64748B" strokeWidth="1.2" />

        {chartRows.map((r, i) => {
          const cx = padL + i * colW + colW / 2;
          const barW = Math.min(20, Math.max(9, colW * 0.58));
          if (r.variance === null) {
            return (
              <text
                key={`vt-${r.day}`}
                x={cx}
                y={tickY}
                fontSize="8.3"
                fill="#64748B"
                textAnchor="end"
                transform={`rotate(-40 ${cx} ${tickY})`}
              >
                {r.shortTick}
              </text>
            );
          }

          const val = r.variance;
          const prev = i > 0 ? chartRows[i - 1].variance : null;
          const closeToPrev =
            prev !== null &&
            ((val >= 0 && prev >= 0) || (val < 0 && prev < 0)) &&
            Math.abs(Math.abs(val) - Math.abs(prev)) <= 6;
          const stagger = closeToPrev && i % 2 === 1;
          const barColor = val > 0 ? '#16A34A' : val < 0 ? '#DC2626' : '#94A3B8';
          const textColor = val > 0 ? '#15803D' : val < 0 ? '#B91C1C' : '#475569';
          const barH = val === 0 ? 2.5 : Math.max(4, Math.abs(val) * (val >= 0 ? scalePos : scaleNeg));
          const barY = val >= 0 ? zeroY - barH : zeroY;
          const valLabel = val > 0 ? `+${val}%` : `${val}%`;
          const labelY =
            val >= 0 ? barY - (stagger ? 13 : 4.5) : barY + barH + (stagger ? 19 : 9.5);

          return (
            <g key={`vb-${r.day}`}>
              <title>
                {tr(
                  `روز ${r.day} (${r.dateJalali}) — انحراف: ${valLabel}`,
                  `Day ${r.day} (${r.dateJalali}) — Variance: ${valLabel}`
                )}
              </title>
              <rect
                x={cx - barW / 2}
                y={barY}
                width={barW}
                height={barH}
                fill={barColor}
                rx="2.5"
              />
              <text
                x={cx}
                y={labelY}
                fontSize="7.6"
                fontWeight="800"
                fill={textColor}
                stroke="#FFFFFF"
                strokeWidth="2.4"
                paintOrder="stroke"
                textAnchor="middle"
              >
                {valLabel}
              </text>
              <text
                x={cx}
                y={tickY}
                fontSize="8.3"
                fill="#64748B"
                textAnchor="end"
                transform={`rotate(-40 ${cx} ${tickY})`}
              >
                {r.shortTick}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  const renderDiscVolumeSvg = () => {
    const ordered = isEn ? [...disciplineCards] : [...disciplineCards].reverse();
    const w = 540;
    const h = 172;
    const padL = 24;
    const padR = 24;
    const padT = 26;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const colW = plotW / ordered.length;
    const maxVal = Math.max(100, ...ordered.map((d) => d.actualHrs));

    return (
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label={tr('حجم کار واقعی اجرا شده به تفکیک واحدهای اجرایی', 'Executed Man-Hours by Discipline')}
      >
        {[0.25, 0.5, 0.75].map((ratio) => (
          <line
            key={ratio}
            x1={padL}
            x2={w - padR}
            y1={padT + plotH * ratio}
            y2={padT + plotH * ratio}
            stroke="#E2E8F0"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        ))}
        <line x1={padL} x2={w - padR} y1={padT + plotH} y2={padT + plotH} stroke="#CBD5E1" strokeWidth="1.2" />
        {ordered.map((d, idx) => {
          const cx = padL + idx * colW + colW / 2;
          const barW = 52;
          const barH = d.actualHrs > 0 ? Math.max(4, (d.actualHrs / maxVal) * plotH) : 0;
          const barY = padT + plotH - barH;
          return (
            <g key={d.key}>
              <title>{`${d.displayLabel}: ${d.actualHrs} ${tr('نفرساعت', 'hrs')} (${d.actualPct}%)`}</title>
              {barH > 0 && (
                <rect x={cx - barW / 2} y={barY} width={barW} height={barH} fill={d.color} rx="4" />
              )}
              <text
                x={cx}
                y={barH > 0 ? barY - 6 : padT + plotH - 6}
                fontSize="10.5"
                fontWeight="800"
                fill="#0F172A"
                textAnchor="middle"
              >
                {d.actualHrs}
              </text>
              <text
                x={cx}
                y={h - 16}
                fontSize="10.5"
                fontWeight="700"
                fill="#334155"
                textAnchor="middle"
              >
                {d.displayLabel}
              </text>
              <text
                x={cx}
                y={h - 4}
                fontSize="9"
                fontWeight="700"
                fill={d.color}
                textAnchor="middle"
              >
                {d.actualPct}%
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  const renderRisksDonutSvg = () => {
    const activeRisks = config.dailyRisks.filter((r) => r.sharePct > 0);
    const total = Math.max(
      1,
      activeRisks.reduce((s, r) => s + r.sharePct, 0)
    );
    const size = 248;
    const cx = size / 2;
    const cy = size / 2;
    const r = 74;
    const strokeW = 36;
    const circ = 2 * Math.PI * r;
    let accAngle = -Math.PI / 2;
    let accLen = 0;

    return (
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[260px] h-auto mx-auto"
        role="img"
        aria-label={tr('ریسک‌ها و مشکلات روز', 'Daily Risks & Bottlenecks')}
      >
        {activeRisks.map((risk) => {
          const frac = risk.sharePct / total;
          const segLen = frac >= 0.999 ? circ : Math.max(0, frac * circ - 1.8);
          const offset = -accLen;
          const midAngle = accAngle + frac * Math.PI;
          accLen += frac * circ;
          accAngle += frac * 2 * Math.PI;

          const labelR = r + strokeW / 2 + 19;
          const lx = cx + labelR * Math.cos(midAngle);
          const ly = cy + labelR * Math.sin(midAngle) + 4;
          const pctLabel = Math.round(frac * 100);
          const riskText = translateRiskLabel(risk.label, lang);

          return (
            <g key={risk.id}>
              <title>{`${riskText}: ${pctLabel}%`}</title>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={risk.color}
                strokeWidth={strokeW}
                strokeDasharray={`${segLen} ${Math.max(0, circ - segLen)}`}
                strokeDashoffset={offset}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
              {pctLabel > 0 && (
                <text
                  x={lx}
                  y={ly}
                  fontSize="12.5"
                  fontWeight="800"
                  fill="#0F172A"
                  stroke="#FFFFFF"
                  strokeWidth="3.5"
                  paintOrder="stroke"
                  strokeLinejoin="round"
                  textAnchor="middle"
                >
                  {pctLabel}%
                </text>
              )}
            </g>
          );
        })}
        <text x={cx} y={cy - 2} textAnchor="middle" fontSize="19" fontWeight="800" fill="#0F172A">
          100%
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#64748B">
          {tr('سهم ریسک', 'Risk Mix')}
        </text>
      </svg>
    );
  };

  // --- Individual Widget Cards (All cards use h-full for equal row alignment) ---
  const resolveWidgetTitle = (id: CustomReportWidgetId): string => {
    const raw = config.widgetTitles[id];
    if (isEn && raw === DEFAULT_WIDGET_TITLES[id]) {
      return DEFAULT_WIDGET_TITLES_EN[id];
    }
    return raw;
  };

  const renderWidgetById = (id: CustomReportWidgetId) => {
    if (!config.visibleWidgets[id]) return null;
    const title = resolveWidgetTitle(id);

    switch (id) {
      case 'scurve':
        return (
          <div
            key={id}
            className="bg-white border border-slate-200/90 rounded-md p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between h-full"
          >
            <h3 className="text-center text-[13px] font-bold text-slate-800 pb-1.5 border-b border-slate-100 mb-2">
              {title}
            </h3>
            <div className="flex-1 flex items-center" dir="ltr">
              {renderSCurveSvg()}
            </div>
          </div>
        );

      case 'disc_gauges':
        return (
          <div
            key={id}
            className="bg-white border border-slate-200/90 rounded-md p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between h-full"
          >
            <h3 className="text-center text-[13px] font-bold text-slate-800 pb-1.5 border-b border-slate-100 mb-2.5">
              {title}
            </h3>
            <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2 items-center" dir={dir}>
              {disciplineCards.map((d) =>
                renderSegmentedGauge(d.actualPct, d.color, d.displayLabel, d.actualHrs, d.planHrs)
              )}
            </div>
          </div>
        );

      case 'disc_volume':
        return (
          <div
            key={id}
            className="bg-white border border-slate-200/90 rounded-md p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between h-full"
          >
            <h3 className="text-center text-[13px] font-bold text-slate-800 pb-1.5 border-b border-slate-100 mb-2">
              {title}
            </h3>
            <div className="flex-1 flex items-center" dir="ltr">
              {renderDiscVolumeSvg()}
            </div>
          </div>
        );

      case 'daily_variance':
        return (
          <div
            key={id}
            className="bg-white border border-slate-200/90 rounded-md p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between h-full"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-100 mb-2">
              <h3 className="text-[13px] font-bold text-slate-800">{title}</h3>
              <div className="flex items-center gap-3 text-[10px] font-semibold">
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#16A34A]" />
                  {tr('انحراف مثبت (پیشروی)', 'Positive (+)')}
                </span>
                <span className="inline-flex items-center gap-1 text-rose-700">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#DC2626]" />
                  {tr('انحراف منفی (تاخیر)', 'Negative (-)')}
                </span>
              </div>
            </div>
            <div className="flex-1 flex items-center" dir="ltr">
              {renderDailyVarianceSvg()}
            </div>
          </div>
        );

      case 'key_activities':
        return (
          <div
            key={id}
            className="bg-white border border-slate-200/90 rounded-md p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col h-full"
          >
            <table className="w-full h-full text-[11px] border-collapse">
              <thead>
                <tr className="bg-[#065F46] text-white font-bold">
                  <th className="py-1.5 px-2 text-center border border-emerald-800/40 w-20">
                    {tr('درصد پیشرفت', 'Progress %')}
                  </th>
                  <th className="py-1.5 px-2 text-center border border-emerald-800/40">{title}</th>
                </tr>
              </thead>
              <tbody>
                {resolvedActivities.map((act) => (
                  <tr key={act.id} className="hover:bg-slate-50">
                    <td
                      className="py-1 px-2 text-center font-extrabold border border-slate-200 tabular-nums"
                      style={getActivityProgressCellStyle(act.progressPct)}
                    >
                      {act.progressPct}%
                    </td>
                    <td className="py-1 px-2 text-center font-semibold text-slate-800 border border-slate-200">
                      {act.title}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'risks_donut':
        return (
          <div
            key={id}
            className="bg-white border border-slate-200/90 rounded-md p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between h-full"
          >
            <h3 className="text-center text-[13px] font-bold text-slate-800 pb-1.5 border-b border-slate-100 mb-2">
              {title}
            </h3>
            <div className="flex-1 flex items-center justify-center py-1" dir="ltr">
              {renderRisksDonutSvg()}
            </div>
            <ul className="space-y-1.5 mt-2.5 text-[10.5px] text-slate-700 border-t border-slate-100 pt-2">
              {config.dailyRisks.map((risk) => (
                <li key={risk.id} className="flex items-start justify-between gap-2">
                  <span className="flex items-start gap-1.5">
                    <span
                      className="w-2.5 h-2.5 mt-1 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: risk.color }}
                    />
                    <span className="leading-snug">{translateRiskLabel(risk.label, lang)}</span>
                  </span>
                  <span className="font-bold tabular-nums text-slate-600 shrink-0">
                    {risk.sharePct}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );

      case 'area_bars':
        return (
          <div
            key={id}
            data-testid="custom-report-area-bars"
            className="bg-white border border-slate-200/90 rounded-md p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between h-full"
          >
            <div className="pb-1.5 border-b border-slate-100 mb-3">
              <h3 className="text-center text-[13px] font-bold text-slate-800">{title}</h3>
            </div>

            <div className="space-y-4 flex-1 flex flex-col justify-center px-1" dir={dir}>
              {areaBars.map((a) => {
                const fillColor = config.accentGreenColor || '#059669';
                const fillPct = Math.max(0, Math.min(100, a.exactPct));
                return (
                  <div key={a.key} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-900 font-extrabold">{a.displayLabel}</span>
                      <span className="text-slate-600 tabular-nums">
                        <strong className="text-emerald-700">{formatNumberFa(a.actualHrs)}</strong>
                        {' / '}
                        <span>{formatNumberFa(a.forecastTotalHrs)}</span>{' '}
                        <span className="text-[10px] font-medium">
                          {tr('نفر-ساعت', 'man-hrs')}
                        </span>
                      </span>
                    </div>

                    {/* Two-part bar: Outer hollow box = 100% forecasted volume; Inner filled green = completed % */}
                    <div
                      className="relative w-full h-8 rounded border-2 bg-slate-50/70 overflow-hidden flex items-center"
                      style={{ borderColor: fillColor }}
                      title={`${a.displayLabel}: ${a.pctRound}% (${a.actualHrs} / ${a.forecastTotalHrs} ${tr('ساعت', 'hrs')})`}
                    >
                      <div
                        data-testid={`area-bar-fill-${a.key}`}
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${fillPct}%`,
                          backgroundColor: fillColor,
                        }}
                      />
                      {/* Always-legible progress % and remaining forecast volume overlay */}
                      <div className="absolute inset-0 px-2 flex items-center justify-between pointer-events-none text-[10px] font-extrabold tabular-nums">
                        <span
                          className={`px-1.5 py-0.5 rounded ${
                            fillPct >= 28
                              ? 'text-white bg-black/15'
                              : 'text-emerald-800 bg-white/90 border border-emerald-200'
                          }`}
                        >
                          {a.pctRound}% {tr('انجام‌شده', 'Done')}
                        </span>
                        <span className="text-[9.5px] font-semibold text-slate-600 bg-white/85 px-1.5 py-0.5 rounded">
                          {tr(`باقیمانده: ${formatNumberFa(a.remainingHrs)}`, `Rem: ${formatNumberFa(a.remainingHrs)}`)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
    }
  };

  const renderTopKpiStrip = () => {
    const kpiBg = config.headerBgColor || '#047857';
    return (
      <div className="grid grid-cols-3 gap-2.5" dir={dir}>
        {/* KPI 1: Cumulative Work */}
        <div
          className="rounded-md p-2.5 text-white flex flex-col items-center justify-center text-center min-h-[78px] shadow-xs"
          style={{ backgroundColor: kpiBg }}
        >
          <div className="text-[11px] font-semibold opacity-95">
            {tr('کار انجام شده تجمعی', 'Cumulative Work Done')}
          </div>
          <div className="text-lg sm:text-xl font-extrabold mt-1 tabular-nums">
            {formatNumberFa(cumulativeHours)}{' '}
            <span className="text-xs sm:text-sm font-bold">{tr('نفرساعت', 'man-hrs')}</span>
          </div>
        </div>

        {/* KPI 2: Overall % & Variance */}
        <div
          data-testid="custom-report-overall-kpi"
          className="rounded-md p-2 text-white flex flex-col items-center justify-center text-center min-h-[78px] shadow-xs"
          style={{ backgroundColor: kpiBg }}
        >
          <div className="text-[11px] font-semibold opacity-95">
            {tr('درصد پیشرفت کل', 'Overall Progress')}
          </div>
          <div className="text-2xl font-extrabold mt-0.5 tabular-nums">{overallPct}%</div>
          <div className="text-[9.5px] font-semibold opacity-95 tabular-nums mt-0.5">
            {tr(
              `برنامه: ${plannedPct}% · انحراف: ${variancePct > 0 ? '+' : ''}${variancePct}%`,
              `Plan: ${plannedPct}% · Var: ${variancePct > 0 ? '+' : ''}${variancePct}%`
            )}
          </div>
        </div>

        {/* KPI 3: Site Temp & Sun Icon */}
        <div
          className="rounded-md px-3 py-2 text-white flex items-center justify-between gap-2 min-h-[78px] shadow-xs"
          style={{ backgroundColor: kpiBg }}
          dir="ltr"
        >
          <div className="space-y-1 text-xs sm:text-sm font-extrabold tabular-nums">
            <div className="flex items-center gap-1.5">
              <span>{tempMax} °C</span>
              <span className="text-rose-200 font-black">↑</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span>{tempMin} °C</span>
              <span className="text-sky-200 font-black">↓</span>
            </div>
          </div>
          <svg width="40" height="40" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
            <defs>
              <radialGradient id="nghscoSun" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="60%" stopColor="#FACC15" />
                <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="24" cy="24" r="22" fill="url(#nghscoSun)" opacity="0.65" />
            <circle cx="24" cy="24" r="12" fill="#FACC15" />
          </svg>
        </div>
      </div>
    );
  };

  const resolvedReportTitle =
    isEn && config.reportTitle === 'گزارش روزانه تعمیرات اساسی ۱۴۰۵'
      ? 'Daily Major Overhaul Executive Report (1405)'
      : config.reportTitle;
  const resolvedDateLabel =
    isEn && config.dateLabel === 'گزارش روز' ? 'Report Date' : config.dateLabel;

  const isDefaultOrder =
    config.widgetOrder.length === DEFAULT_WIDGET_ORDER.length &&
    DEFAULT_WIDGET_ORDER.every(
      (id, idx) => config.widgetOrder[idx] === id && config.visibleWidgets[id]
    );

  return (
    <div className="space-y-5">
      {/* Control Toolbar (Hidden on Print) */}
      <section className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            {tr(
              'داشبورد گزارش روزانه سفارشی (منطبق با قالب استاندارد PDF)',
              'Custom Daily Executive Report (Standard PDF Layout)'
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {tr('حالت فعلی:', 'Active Mode:')}{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {isLive
                ? tr(
                    'همگام‌سازی زنده با داده‌های XML و شیت Data',
                    'Live Sync with MSP XML & Data Sheet'
                  )
                : tr('مقادیر سفارشی دستی', 'Manual Custom Override')}
            </strong>{' '}
            ·{' '}
            {tr(
              'قابلیت ویرایش متن‌ها، تغییر ترتیب/نمایش باکس‌ها، اتصال فعالیت‌ها به MSP و خروجی A4 PDF',
              'Editable titles, reorderable widgets, live MSP task links & A4 landscape PDF export'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => patchConfig({ dataSourceMode: 'live_sync' })}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                isLive
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tr('داده‌های زنده پروژه', 'Live Project Data')}
            </button>
            <button
              type="button"
              onClick={handleEnterManualMode}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                !isLive
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tr('ویرایش عددی دستی', 'Manual Override')}
            </button>
          </div>
          {!isLive && (
            <button
              type="button"
              onClick={() => {
                seedManualOverridesFromLive(true);
                onNotify(
                  tr(
                    'همه اعداد حالت دستی از آخرین داده‌های زنده پروژه بازخوانی شد.',
                    'Manual fields reloaded from latest live project data.'
                  )
                );
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 hover:bg-sky-100 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              {tr('بازخوانی از داده زنده', 'Seed from Live')}
            </button>
          )}

          {onOpenMspImport && (
            <button
              type="button"
              onClick={onOpenMspImport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {tr('بارگذاری XML جدید MSP', 'Import MSP XML')}
            </button>
          )}

          <button
            type="button"
            onClick={() => handleAutoExtractKeyActivities()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {tr(
              `استخراج خودکار ${toPersianDigits(keyActivityCount)} فعالیت سنگین`,
              `Auto-Extract Top ${keyActivityCount}`
            )}
          </button>

          <button
            type="button"
            disabled={aiKeyLoading}
            onClick={() => void handleAiExtractKeyActivities()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-purple-300 dark:border-purple-800 bg-purple-50/80 dark:bg-purple-950/30 text-purple-800 dark:text-purple-200 hover:bg-purple-100 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {aiKeyLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {tr(
              `انتخاب هوشمند AI (${toPersianDigits(keyActivityCount)})`,
              `AI Pick (${keyActivityCount})`
            )}
          </button>

          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
            {([5, 10] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setKeyActivityCount(cnt)}
                className={`px-2 py-1.5 rounded-md font-bold tabular-nums cursor-pointer ${
                  keyActivityCount === cnt
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {toPersianDigits(cnt)}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowEditor((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {showEditor
              ? tr('بستن پنل سفارشی‌سازی', 'Close Customizer')
              : tr('سفارشی‌سازی و ویرایش گزارش', 'Customize Report')}
          </button>

          <button
            type="button"
            disabled={pdfLoading}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white cursor-pointer whitespace-nowrap"
          >
            {pdfLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            {pdfLoading
              ? tr('در حال تولید PDF...', 'Generating PDF...')
              : tr('دانلود PDF (A4 افقی)', 'Download PDF (A4 Landscape)')}
          </button>

          <button
            type="button"
            onClick={handleBrowserPrint}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            {tr('چاپ', 'Print')}
          </button>
        </div>
      </section>

      {/* Export / Print Section Selection Bar */}
      <div className="no-print max-w-[1320px] mx-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          {tr('بخش‌های مشمول در چاپ و PDF:', 'Sections Included in Print / PDF:')}
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={exportSections.includeMainSheet}
              onChange={(e) => patchExportSections({ includeMainSheet: e.target.checked })}
              className="rounded border-slate-300"
            />
            {tr('صفحه اصلی داشبورد (صفحه ۱)', 'Main Dashboard Sheet (Page 1)')}
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={exportSections.includeUpcomingAttention}
              onChange={(e) => patchExportSections({ includeUpcomingAttention: e.target.checked })}
              className="rounded border-slate-300"
            />
            {tr('موارد نیازمند توجه آتی (صفحه ۲)', 'Upcoming Critical Watchlist (Page 2)')}
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={exportSections.includeAiLookahead}
              onChange={(e) => patchExportSections({ includeAiLookahead: e.target.checked })}
              className="rounded border-slate-300"
            />
            {tr('جمع‌بندی AI روزهای آتی', 'AI Lookahead Brief')}
          </label>
        </div>
      </div>

      {aiErrorMsg && (
        <div
          role="alert"
          className="no-print rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-200"
        >
          {aiErrorMsg}
        </div>
      )}

      {/* Customization Drawer Panel (Hidden on Print) */}
      {showEditor && (
        <section className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'general', label: tr('۱. سربرگ، رنگ و KPI', '1. Header, Colors & KPIs') },
                  { id: 'widgets', label: tr('۲. چیدمان و چاپ/PDF', '2. Layout & Export') },
                  { id: 'activities', label: tr('۳. فعالیت‌های کلیدی', '3. Key Activities') },
                  { id: 'risks', label: tr('۴. ریسک‌ها و مشکلات', '4. Daily Risks') },
                  { id: 'metrics', label: tr('۵. گرایش‌ها، نواحی و نمودار', '5. Disc, Areas & Curve') },
                  { id: 'upcoming', label: tr('۶. موارد نیازمند توجه آتی', '6. Upcoming Attention') },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEditorTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                    editorTab === tab.id
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleResetDefault}
              className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {tr('بازنشانی به قالب پیش‌فرض PDF', 'Reset to Default PDF Layout')}
            </button>
          </div>

          {editorTab === 'general' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">
                  {tr('عنوان اصلی سربرگ گزارش', 'Main Report Banner Title')}
                </label>
                <input
                  type="text"
                  value={config.reportTitle}
                  onChange={(e) => patchConfig({ reportTitle: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  {tr('برچسب تاریخ', 'Date Caption')}
                </label>
                <input
                  type="text"
                  value={config.dateLabel}
                  onChange={(e) => patchConfig({ dateLabel: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  {tr('تاریخ گزارش (در حالت دستی)', 'Report Date (Manual Mode)')}
                </label>
                <input
                  type="text"
                  value={config.reportDateText}
                  onChange={(e) => patchConfig({ reportDateText: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  {tr('رنگ سربرگ و باکس‌های KPI', 'Header & KPI Card Color')}
                </label>
                <input
                  type="color"
                  value={config.headerBgColor}
                  onChange={(e) => patchConfig({ headerBgColor: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 cursor-pointer"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  {tr('رنگ نمودار برنامه و نواحی', 'Plan & Area Bar Accent')}
                </label>
                <input
                  type="color"
                  value={config.accentGreenColor}
                  onChange={(e) => patchConfig({ accentGreenColor: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 cursor-pointer"
                />
              </div>

              {!isLive && (
                <>
                  <div>
                    <label className="block font-semibold mb-1">
                      {tr('درصد پیشرفت واقعی کل (%)', 'Manual Overall Actual (%)')}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={config.manualOverhaulPct}
                      onChange={(e) => {
                        const v = Number(e.target.value) || 0;
                        const p = config.manualPlannedPct ?? liveKpis.plannedProgressPct;
                        patchConfig({
                          manualOverhaulPct: v,
                          manualVariancePct: Math.round((v - p) * 10) / 10,
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      {tr('درصد برنامه مبنا کل (%)', 'Manual Overall Plan (%)')}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={config.manualPlannedPct ?? liveKpis.plannedProgressPct}
                      onChange={(e) => {
                        const p = Number(e.target.value) || 0;
                        patchConfig({
                          manualPlannedPct: p,
                          manualVariancePct: Math.round((config.manualOverhaulPct - p) * 10) / 10,
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      {tr('انحراف از برنامه دستی (%)', 'Manual Variance (%)')}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={
                        config.manualVariancePct ??
                        Math.round(
                          (config.manualOverhaulPct -
                            (config.manualPlannedPct ?? liveKpis.plannedProgressPct)) *
                            10
                        ) / 10
                      }
                      onChange={(e) =>
                        patchConfig({ manualVariancePct: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      {tr('کار انجام‌شده تجمعی دستی (ساعت)', 'Manual Cumulative Man-Hours')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={config.manualCumulativeHours}
                      onChange={(e) =>
                        patchConfig({ manualCumulativeHours: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      {tr('حداکثر دما دستی (°C)', 'Manual Max Temp (°C)')}
                    </label>
                    <input
                      type="number"
                      value={config.manualTempMax}
                      onChange={(e) => patchConfig({ manualTempMax: Number(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">
                      {tr('حداقل دما دستی (°C)', 'Manual Min Temp (°C)')}
                    </label>
                    <input
                      type="number"
                      value={config.manualTempMin}
                      onChange={(e) => patchConfig({ manualTempMin: Number(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {editorTab === 'widgets' && (
            <div className="space-y-2 text-xs">
              <p className="text-slate-500 dark:text-slate-400 mb-2">
                {tr(
                  'می‌توانید هر باکس را فعال/غیرفعال کنید، عنوان آن را ویرایش کنید یا جایگاه باکس‌ها را جابه‌جا نمایید:',
                  'Enable/disable widgets, rename card titles, or reorder widgets on the report sheet:'
                )}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {config.widgetOrder.map((wId, idx) => (
                  <div
                    key={wId}
                    className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60"
                  >
                    <input
                      type="checkbox"
                      checked={config.visibleWidgets[wId]}
                      onChange={() => handleToggleWidget(wId)}
                      aria-label={tr(`نمایش ${config.widgetTitles[wId]}`, `Toggle ${resolveWidgetTitle(wId)}`)}
                      className="rounded border-slate-300"
                    />
                    <input
                      type="text"
                      value={config.widgetTitles[wId]}
                      onChange={(e) => handleUpdateWidgetTitle(wId, e.target.value)}
                      className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold"
                    />
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveWidget(wId, -1)}
                      aria-label={tr('انتقال به بالا', 'Move Up')}
                      className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === config.widgetOrder.length - 1}
                      onClick={() => handleMoveWidget(wId, 1)}
                      aria-label={tr('انتقال به پایین', 'Move Down')}
                      className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {editorTab === 'activities' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  {tr(
                    `درصد پیشرفت هر فعالیت کلیدی را مستقیم وارد کنید یا با جستجو به یکی از ${toPersianDigits(state.tasks.length)} فعالیت MSP متصل نمایید:`,
                    `Enter activity progress manually or link directly to one of ${state.tasks.length} MSP activities:`
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search
                      className={`w-3.5 h-3.5 text-slate-400 absolute ${
                        isEn ? 'left-2.5' : 'right-2.5'
                      } top-1/2 -translate-y-1/2 pointer-events-none`}
                    />
                    <input
                      type="search"
                      value={taskSearchQuery}
                      onChange={(e) => setTaskSearchQuery(e.target.value)}
                      placeholder={tr('جستجو در فعالیت‌های MSP...', 'Search MSP tasks...')}
                      className={`w-48 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 ${
                        isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'
                      } py-1.5 text-[11px]`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddActivity}
                    className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {tr('افزودن فعالیت کلیدی', 'Add Key Activity')}
                  </button>
                </div>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {config.keyActivities.map((act, idx) => {
                  const linkedTask = act.linkedTaskId ? taskMap.get(act.linkedTaskId) : undefined;
                  const selectTasks =
                    linkedTask && !filteredMspTasks.some((t) => t.id === linkedTask.id)
                      ? [linkedTask, ...filteredMspTasks]
                      : filteredMspTasks;
                  return (
                    <div
                      key={act.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50"
                    >
                      <input
                        type="text"
                        value={act.title}
                        onChange={(e) => handleUpdateActivity(act.id, { title: e.target.value })}
                        className="md:col-span-5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-medium"
                      />
                      <div className="md:col-span-2 flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={act.progressPct}
                          onChange={(e) =>
                            handleUpdateActivity(act.id, {
                              progressPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-center font-bold tabular-nums"
                        />
                        <span>%</span>
                      </div>
                      <div className="md:col-span-3 flex items-center gap-1">
                        <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <select
                          value={act.linkedTaskId ?? ''}
                          onChange={(e) => {
                            const taskId = e.target.value || undefined;
                            const linked = taskId ? taskMap.get(taskId) : undefined;
                            handleUpdateActivity(act.id, {
                              linkedTaskId: taskId,
                              progressPct: linked ? Math.round(linked.percentComplete) : act.progressPct,
                            });
                          }}
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-[11px]"
                        >
                          <option value="">{tr('— مقدار دستی —', '— Manual Value —')}</option>
                          {selectTasks.map((t) => (
                            <option key={t.id} value={t.id}>
                              [{t.wbs}] {t.taskName.slice(0, 32)} ({Math.round(t.percentComplete)}%)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-2 flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveActivity(act.id, -1)}
                          aria-label={tr('انتقال به بالا', 'Move Up')}
                          className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === config.keyActivities.length - 1}
                          onClick={() => handleMoveActivity(act.id, 1)}
                          aria-label={tr('انتقال به پایین', 'Move Down')}
                          className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteActivity(act.id)}
                          aria-label={tr('حذف فعالیت', 'Delete Activity')}
                          className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {editorTab === 'risks' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 dark:text-slate-400">
                    {tr(
                      'ویرایش موارد نمودار دایره‌ای «ریسک‌ها و مشکلات روز»:',
                      'Edit items in the Daily Risks & Bottlenecks donut chart:'
                    )}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold tabular-nums ${
                      riskSumPct === 100
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                    }`}
                  >
                    {tr(`جمع کل: ${toPersianDigits(riskSumPct)}٪`, `Total: ${riskSumPct}%`)}
                  </span>
                  {riskSumPct !== 100 && riskSumPct > 0 && (
                    <button
                      type="button"
                      onClick={handleNormalizeRisks}
                      className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {tr('تراز به ۱۰۰٪', 'Normalize to 100%')}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleAddRisk}
                  className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {tr('افزودن ریسک', 'Add Risk')}
                </button>
              </div>
              <div className="space-y-2">
                {config.dailyRisks.map((rk) => (
                  <div
                    key={rk.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50"
                  >
                    <input
                      type="color"
                      value={rk.color}
                      onChange={(e) => handleUpdateRisk(rk.id, { color: e.target.value })}
                      className="w-9 h-8 rounded border border-slate-300 cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={rk.label}
                      onChange={(e) => handleUpdateRisk(rk.id, { label: e.target.value })}
                      className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={rk.sharePct}
                        onChange={(e) =>
                          handleUpdateRisk(rk.id, {
                            sharePct: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-20 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-center font-bold tabular-nums"
                      />
                      <span>%</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRisk(rk.id)}
                      aria-label={tr('حذف ریسک', 'Delete Risk')}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {editorTab === 'metrics' && (
            <div className="space-y-5 text-xs">
              {isLive && (
                <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
                  <span>
                    {tr(
                      'برای ویرایش عددی گرایش‌ها، نواحی و نقاط نمودار S-Curve، ابتدا وارد حالت «ویرایش عددی دستی» شوید (اعداد زنده فعلی به‌صورت خودکار کپی می‌شوند).',
                      'Switch to Manual Override mode to edit disciplines, areas, and S-Curve points (live values are seeded automatically).'
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={handleEnterManualMode}
                    className="btn-accent px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {tr('فعال‌سازی ویرایش دستی (کپی از زنده)', 'Enable Manual Mode (Seed Live)')}
                  </button>
                </div>
              )}

              {/* Disciplines Manual Editor */}
              <div className="space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">
                  {tr('۱. واحدهای اجرایی (۴ گرایش)', '1. Disciplines (4 Units)')}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {(config.manualDisciplines && config.manualDisciplines.length > 0
                    ? config.manualDisciplines
                    : liveDisciplineDefaults
                  ).map((disc) => (
                    <div
                      key={disc.key}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-2.5 grid grid-cols-4 gap-2 items-center"
                    >
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        {translateDisciplineAny(disc.key, lang)}
                      </span>
                      <label className="text-[10px]">
                        {tr('پیشرفت %', 'Act %')}
                        <input
                          disabled={isLive}
                          type="number"
                          step="0.1"
                          min={0}
                          max={100}
                          value={disc.actualPct}
                          onChange={(e) => {
                            const baseList =
                              config.manualDisciplines && config.manualDisciplines.length > 0
                                ? config.manualDisciplines
                                : liveDisciplineDefaults;
                            patchConfig({
                              manualDisciplines: baseList.map((item) =>
                                item.key === disc.key
                                  ? { ...item, actualPct: Number(e.target.value) || 0 }
                                  : item
                              ),
                            });
                          }}
                          className="w-full mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 tabular-nums disabled:opacity-60"
                        />
                      </label>
                      <label className="text-[10px]">
                        {tr('ساعت واقعی', 'Act Hrs')}
                        <input
                          disabled={isLive}
                          type="number"
                          min={0}
                          value={disc.actualHrs}
                          onChange={(e) => {
                            const baseList =
                              config.manualDisciplines && config.manualDisciplines.length > 0
                                ? config.manualDisciplines
                                : liveDisciplineDefaults;
                            patchConfig({
                              manualDisciplines: baseList.map((item) =>
                                item.key === disc.key
                                  ? { ...item, actualHrs: Number(e.target.value) || 0 }
                                  : item
                              ),
                            });
                          }}
                          className="w-full mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 tabular-nums disabled:opacity-60"
                        />
                      </label>
                      <label className="text-[10px]">
                        {tr('حجم کل', 'Plan Hrs')}
                        <input
                          disabled={isLive}
                          type="number"
                          min={0}
                          value={disc.planHrs}
                          onChange={(e) => {
                            const baseList =
                              config.manualDisciplines && config.manualDisciplines.length > 0
                                ? config.manualDisciplines
                                : liveDisciplineDefaults;
                            patchConfig({
                              manualDisciplines: baseList.map((item) =>
                                item.key === disc.key
                                  ? { ...item, planHrs: Number(e.target.value) || 0 }
                                  : item
                              ),
                            });
                          }}
                          className="w-full mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 tabular-nums disabled:opacity-60"
                        />
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              {/* Areas Manual Editor */}
              <div className="space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">
                  {tr('۲. نواحی کارخانه (Core / Utility / MHU)', '2. Plant Areas (Core / Utility / MHU)')}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {(config.manualAreas && config.manualAreas.length > 0
                    ? config.manualAreas
                    : liveAreaDefaults
                  ).map((area) => (
                    <div
                      key={area.key}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-2.5 grid grid-cols-3 gap-2 items-center"
                    >
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        {translateAreaAny(area.key, lang, true)}
                      </span>
                      <label className="text-[10px]">
                        {tr('انجام‌شده', 'Actual Hrs')}
                        <input
                          disabled={isLive}
                          type="number"
                          min={0}
                          value={area.actualHrs}
                          onChange={(e) => {
                            const baseList =
                              config.manualAreas && config.manualAreas.length > 0
                                ? config.manualAreas
                                : liveAreaDefaults;
                            patchConfig({
                              manualAreas: baseList.map((item) =>
                                item.key === area.key
                                  ? { ...item, actualHrs: Number(e.target.value) || 0 }
                                  : item
                              ),
                            });
                          }}
                          className="w-full mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 tabular-nums disabled:opacity-60"
                        />
                      </label>
                      <label className="text-[10px]">
                        {tr('کل پیش‌بینی', 'Total Hrs')}
                        <input
                          disabled={isLive}
                          type="number"
                          min={0}
                          value={area.forecastTotalHrs}
                          onChange={(e) => {
                            const baseList =
                              config.manualAreas && config.manualAreas.length > 0
                                ? config.manualAreas
                                : liveAreaDefaults;
                            patchConfig({
                              manualAreas: baseList.map((item) =>
                                item.key === area.key
                                  ? { ...item, forecastTotalHrs: Number(e.target.value) || 0 }
                                  : item
                              ),
                            });
                          }}
                          className="w-full mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 tabular-nums disabled:opacity-60"
                        />
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              {/* Daily S-Curve & Variance Points */}
              <div className="space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">
                  {tr('۳. نقاط روزانه S-Curve و انحراف از برنامه', '3. Daily S-Curve & Variance Points')}
                </div>
                <div className="overflow-x-auto max-h-60 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-[11px] border-collapse">
                    <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800">
                      <tr>
                        <th className="py-1.5 px-2 text-center">{tr('روز', 'Day')}</th>
                        <th className="py-1.5 px-2 text-center">{tr('تاریخ', 'Date')}</th>
                        <th className="py-1.5 px-2 text-center">{tr('برنامه %', 'Plan %')}</th>
                        <th className="py-1.5 px-2 text-center">{tr('واقعی %', 'Actual %')}</th>
                        <th className="py-1.5 px-2 text-center">{tr('انحراف %', 'Var %')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {(config.manualChartPoints && config.manualChartPoints.length > 0
                        ? config.manualChartPoints
                        : liveChartDefaults
                      ).map((pt) => (
                        <tr key={pt.day}>
                          <td className="py-1 px-2 text-center tabular-nums font-bold">{pt.day}</td>
                          <td className="py-1 px-2 text-center tabular-nums">{pt.dateJalali}</td>
                          <td className="py-1 px-2 text-center">
                            <input
                              disabled={isLive}
                              type="number"
                              step="0.1"
                              min={0}
                              max={100}
                              value={pt.planPct}
                              onChange={(e) => {
                                const planPct = Number(e.target.value) || 0;
                                const baseList =
                                  config.manualChartPoints && config.manualChartPoints.length > 0
                                    ? config.manualChartPoints
                                    : liveChartDefaults;
                                patchConfig({
                                  manualChartPoints: baseList.map((row) =>
                                    row.day === pt.day
                                      ? {
                                          ...row,
                                          planPct,
                                          variance:
                                            row.actualPct !== null
                                              ? Math.round((row.actualPct - planPct) * 10) / 10
                                              : null,
                                        }
                                      : row
                                  ),
                                });
                              }}
                              className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-0.5 text-center tabular-nums disabled:opacity-60"
                            />
                          </td>
                          <td className="py-1 px-2 text-center">
                            <input
                              disabled={isLive}
                              type="number"
                              step="0.1"
                              min={0}
                              max={100}
                              value={pt.actualPct ?? ''}
                              placeholder="—"
                              onChange={(e) => {
                                const raw = e.target.value;
                                const actualPct = raw === '' ? null : Number(raw);
                                const baseList =
                                  config.manualChartPoints && config.manualChartPoints.length > 0
                                    ? config.manualChartPoints
                                    : liveChartDefaults;
                                patchConfig({
                                  manualChartPoints: baseList.map((row) =>
                                    row.day === pt.day
                                      ? {
                                          ...row,
                                          actualPct,
                                          variance:
                                            actualPct !== null
                                              ? Math.round((actualPct - row.planPct) * 10) / 10
                                              : null,
                                        }
                                      : row
                                  ),
                                });
                              }}
                              className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-0.5 text-center tabular-nums disabled:opacity-60"
                            />
                          </td>
                          <td
                            dir="ltr"
                            className={`py-1 px-2 text-center tabular-nums font-bold ${
                              pt.variance === null
                                ? 'text-slate-400'
                                : pt.variance >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {pt.variance === null
                              ? '—'
                              : `${pt.variance > 0 ? '+' : ''}${pt.variance}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {editorTab === 'upcoming' && (
            <div className="space-y-3 text-xs">
              {isLive && (
                <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
                  <span>
                    {tr(
                      'در حالت زنده این فهرست به‌طور خودکار از مسیر بحرانی، شناوری کم و پیش‌نیازهای بحرانی XML استخراج می‌شود. برای ویرایش دستی فعال‌سازی نمایید:',
                      'In Live mode this list is auto-computed from MSP critical path, float, and predecessor links. Switch to Manual Override to edit rows:'
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={handleEnterManualMode}
                    className="btn-accent px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {tr('فعال‌سازی ویرایش دستی', 'Enable Manual Mode')}
                  </button>
                </div>
              )}

              {!isLive && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const nextRow: CustomReportUpcomingOverride = {
                        id: `UP-${Date.now().toString().slice(-4)}`,
                        wbs: '1.x',
                        taskName: tr('فعالیت بحرانی یا در آستانه بحرانی جدید', 'New Critical / Near-Critical Item'),
                        discipline: 'Mechanical',
                        area: 'Core',
                        remainingHours: 40,
                        baselineWork: 40,
                        percentComplete: 0,
                        plannedPercent: 20,
                        finishDateStr: headerDateText,
                        statusLabel: tr('در آستانه بحرانی', 'Near-Critical'),
                      };
                      patchConfig({ manualUpcomingItems: [...manualUpcomingList, nextRow] });
                    }}
                    className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {tr('افزودن ردیف توجه آتی', 'Add Attention Row')}
                  </button>
                </div>
              )}

              <div className="space-y-2 max-h-72 overflow-y-auto">
                {manualUpcomingList.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 md:grid-cols-12 gap-1.5 items-center p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50"
                  >
                    <input
                      disabled={isLive}
                      type="text"
                      value={row.wbs}
                      onChange={(e) =>
                        patchConfig({
                          manualUpcomingItems: manualUpcomingList.map((x) =>
                            x.id === row.id ? { ...x, wbs: e.target.value } : x
                          ),
                        })
                      }
                      className="md:col-span-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 font-mono-num disabled:opacity-60"
                    />
                    <input
                      disabled={isLive}
                      type="text"
                      value={row.taskName}
                      onChange={(e) =>
                        patchConfig({
                          manualUpcomingItems: manualUpcomingList.map((x) =>
                            x.id === row.id ? { ...x, taskName: e.target.value } : x
                          ),
                        })
                      }
                      className="md:col-span-4 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 disabled:opacity-60"
                    />
                    <input
                      disabled={isLive}
                      type="text"
                      value={row.statusLabel}
                      onChange={(e) =>
                        patchConfig({
                          manualUpcomingItems: manualUpcomingList.map((x) =>
                            x.id === row.id ? { ...x, statusLabel: e.target.value } : x
                          ),
                        })
                      }
                      className="md:col-span-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 disabled:opacity-60"
                    />
                    <select
                      disabled={isLive}
                      value={row.discipline}
                      onChange={(e) =>
                        patchConfig({
                          manualUpcomingItems: manualUpcomingList.map((x) =>
                            x.id === row.id ? { ...x, discipline: e.target.value as Discipline } : x
                          ),
                        })
                      }
                      className="md:col-span-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-1 text-[10.5px] disabled:opacity-60"
                    >
                      <option value="Mechanical">Mech</option>
                      <option value="Electrical">Elec</option>
                      <option value="Instrumentation">Inst</option>
                      <option value="Refractory">Refr</option>
                    </select>
                    <select
                      disabled={isLive}
                      value={row.area}
                      onChange={(e) =>
                        patchConfig({
                          manualUpcomingItems: manualUpcomingList.map((x) =>
                            x.id === row.id ? { ...x, area: e.target.value as PlantArea } : x
                          ),
                        })
                      }
                      className="md:col-span-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-1 text-[10.5px] disabled:opacity-60"
                    >
                      <option value="Core">Core</option>
                      <option value="MHU">MHU</option>
                      <option value="Utility">Util</option>
                    </select>
                    <input
                      disabled={isLive}
                      type="number"
                      value={row.remainingHours}
                      onChange={(e) =>
                        patchConfig({
                          manualUpcomingItems: manualUpcomingList.map((x) =>
                            x.id === row.id ? { ...x, remainingHours: Number(e.target.value) || 0 } : x
                          ),
                        })
                      }
                      className="md:col-span-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-center tabular-nums disabled:opacity-60"
                      title={tr('باقیمانده (ساعت)', 'Remaining Hrs')}
                    />
                    <input
                      disabled={isLive}
                      type="number"
                      min={0}
                      max={100}
                      value={row.percentComplete}
                      onChange={(e) =>
                        patchConfig({
                          manualUpcomingItems: manualUpcomingList.map((x) =>
                            x.id === row.id ? { ...x, percentComplete: Number(e.target.value) || 0 } : x
                          ),
                        })
                      }
                      className="md:col-span-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-center tabular-nums disabled:opacity-60"
                      title={tr('واقعی %', 'Actual %')}
                    />
                    {!isLive && (
                      <button
                        type="button"
                        onClick={() =>
                          patchConfig({
                            manualUpcomingItems: manualUpcomingList.filter((x) => x.id !== row.id),
                          })
                        }
                        aria-label={tr('حذف ردیف', 'Delete Row')}
                        className="md:col-span-1 p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded justify-self-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* A4 Landscape Executive Daily Report Sheet (Crisp Light Canvas for Executive PDF) */}
      <article
        ref={sheetRef}
        dir={dir}
        className={`${
          exportSections.includeMainSheet ? '' : 'no-print'
        } print-sheet bg-[#F8FAFC] text-slate-900 border border-slate-200/90 rounded-lg p-3.5 shadow-sm max-w-[1320px] mx-auto space-y-3 overflow-hidden`}
      >
        {/* Top Executive Banner */}
        <header
          className="text-white px-4 py-2.5 rounded-md flex items-center justify-between gap-3 shadow-xs"
          style={{ backgroundColor: config.headerBgColor || '#047857' }}
        >
          {/* Brand Logo + NGHSCO */}
          <div className="flex items-center gap-2.5 shrink-0">
            <BrandLogo imgClassName="h-9 w-auto object-contain" framed />
            <div className="leading-tight">
              <div className="text-xs sm:text-sm font-extrabold tracking-tight">
                {tr('مجتمع فولاد غدیر نی‌ریز', 'NGHSCO Steel Complex')}
              </div>
              <div className="text-[8.5px] font-medium tracking-wider opacity-90" dir="ltr">
                NEYRIZ GHADIR STEEL COMPLEX
              </div>
            </div>
          </div>

          {/* Center Title */}
          <h1 className="text-base sm:text-xl font-extrabold text-center tracking-tight">
            {resolvedReportTitle}
          </h1>

          {/* Date Block */}
          <div className="text-center shrink-0 leading-snug bg-white/15 rounded-md px-3 py-1">
            <div className="text-[10.5px] font-semibold opacity-95">{resolvedDateLabel}</div>
            <div className="text-xs sm:text-sm font-extrabold tabular-nums">
              {isEn ? headerDateText : toPersianDigits(headerDateText)}
            </div>
          </div>
        </header>

        {isDefaultOrder ? (
          <>
            {/* ROW 1: 3 Top KPIs + 4 Discipline Gauges | S-Curve */}
            <div className="grid grid-cols-1 lg:grid-cols-12 print-custom-grid-12 gap-3 items-stretch">
              <div className="lg:col-span-6 print-col-span-6 flex flex-col gap-3">
                {renderTopKpiStrip()}
                <div className="flex-1">{renderWidgetById('disc_gauges')}</div>
              </div>
              <div className="lg:col-span-6 print-col-span-6">{renderWidgetById('scurve')}</div>
            </div>

            {/* ROW 2: Executed Volume by Discipline | Daily Variance (Red/Green) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 print-custom-grid-12 gap-3 items-stretch">
              <div className="lg:col-span-6 print-col-span-6">{renderWidgetById('disc_volume')}</div>
              <div className="lg:col-span-6 print-col-span-6">{renderWidgetById('daily_variance')}</div>
            </div>

            {/* ROW 3: Key Activities Table | Daily Risks Donut | Area Two-Part Man-Hours */}
            <div className="grid grid-cols-1 lg:grid-cols-12 print-custom-grid-12 gap-3 items-stretch">
              <div className="lg:col-span-4 print-col-span-4">{renderWidgetById('key_activities')}</div>
              <div className="lg:col-span-4 print-col-span-4">{renderWidgetById('risks_donut')}</div>
              <div className="lg:col-span-4 print-col-span-4">{renderWidgetById('area_bars')}</div>
            </div>
          </>
        ) : (
          /* Dynamic Customizable Grid when user reorders or hides/swaps widgets */
          <div className="space-y-3">
            {renderTopKpiStrip()}
            <div className="grid grid-cols-1 lg:grid-cols-12 print-custom-grid-12 gap-3 items-stretch">
              {config.widgetOrder
                .filter((id) => config.visibleWidgets[id])
                .map((id) => {
                  const spanClass =
                    id === 'key_activities' || id === 'risks_donut' || id === 'area_bars'
                      ? 'lg:col-span-4 print-col-span-4'
                      : 'lg:col-span-6 print-col-span-6';
                  return (
                    <div key={id} className={spanClass}>
                      {renderWidgetById(id)}
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* Slim Executive Document Attribution & Signature Footer */}
        <footer className="pt-1.5 border-t border-slate-200 flex items-center justify-between gap-2 text-[9.5px] text-slate-500">
          <span>
            {tr(
              'مجتمع فولاد غدیر نی‌ریز (NGHSCO) · واحد برنامه‌ریزی و کنترل پروژه اورهال PERED',
              'NGHSCO · PERED Overhaul Planning & Project Control Office'
            )}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span dir="ltr" className="font-semibold text-slate-600">Masoud A.</span>
            <DigitalSignatureMark size={15} variant="light-bg" />
          </span>
        </footer>
      </article>

      {/* Upcoming Critical & Near-Critical Lookahead Watchlist + Gemini AI Synthesis */}
      <section
        ref={upcomingPrintRef}
        data-testid="upcoming-critical-attention-section"
        className={`${
          exportSections.includeUpcomingAttention
            ? exportSections.includeMainSheet
              ? 'print-page-break'
              : ''
            : 'no-print'
        } max-w-[1320px] mx-auto rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-white dark:bg-slate-900 print:border-slate-300 print:bg-white print:text-slate-900 print:p-3 p-5 space-y-4`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white print:text-slate-900">
                {tr(
                  'موارد نیازمند توجه در روزهای آتی (مسیر بحرانی، پیش‌نیازها و فعالیت‌های در آستانه بحرانی)',
                  'Upcoming Days Attention Watchlist (Critical Path, Predecessors & Low-Float Risks)'
                )}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 print:text-slate-600 mt-0.5">
                {tr(
                  `پایش فعالیت‌های بحرانی فعال، پیش‌نیازهای مستقیم مسیر بحرانی، شناوری کم (≤۲۰ ساعت) و شروع‌های سنگین تا ۴ روز آینده (مبنای روز ${toPersianDigits(filters.reportDay)})`,
                  `Monitoring active critical tasks, direct critical-path predecessors, low float (≤20 hrs), and heavy starts within 4-day lookahead (Day ${filters.reportDay})`
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={aiCriticalLoading || upcomingCriticalItems.length === 0}
            onClick={() => void handleAiAnalyzeUpcomingCritical()}
            className="no-print no-pdf inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white cursor-pointer whitespace-nowrap"
          >
            {aiCriticalLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {aiCriticalLoading
              ? tr('در حال تحلیل هوشمند...', 'Analyzing with AI...')
              : tr('تحلیل هوشمند AI روزهای آتی', 'AI Critical Lookahead Analysis')}
          </button>
        </div>

        {aiCriticalResult && (
          <div
            data-pdf-row
            className={`${
              exportSections.includeAiLookahead ? '' : 'no-print no-pdf'
            } rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/50 dark:bg-purple-950/20 print:bg-slate-50 print:border-slate-300 p-4 space-y-3`}
          >
            <div className="text-xs font-bold text-purple-900 dark:text-purple-200 print:text-slate-900">
              {tr('جمع‌بندی و توصیه‌های جبرانی هوش مصنوعی (Gemini)', 'Gemini Executive Lookahead Brief')}
            </div>
            {aiCriticalResult.summary && (
              <p className="text-xs text-slate-700 dark:text-slate-200 print:text-slate-800 leading-6">
                {aiCriticalResult.summary}
              </p>
            )}
            {aiCriticalResult.items.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {aiCriticalResult.items.map((aiItem, i) => (
                  <div
                    key={`${aiItem.wbs}-${i}`}
                    className="rounded-lg border border-purple-200/80 dark:border-purple-900/40 bg-white dark:bg-slate-900 print:bg-white print:border-slate-300 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white print:text-slate-900 truncate">
                        [{aiItem.wbs}] {aiItem.title}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold shrink-0">
                        {aiItem.urgency}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 print:text-slate-700">
                      {aiItem.riskReason}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {tr('اقدام جبرانی:', 'Mitigation:')} {aiItem.recommendedAction} ({aiItem.owner})
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 print:border-slate-300">
          <table className={`w-full text-xs border-collapse ${isEn ? 'text-left' : 'text-right'}`}>
            <thead className="bg-slate-100 dark:bg-slate-800/80 print:bg-slate-100 text-slate-700 dark:text-slate-200 print:text-slate-800">
              <tr>
                <th className="py-2 px-2.5 font-bold">WBS</th>
                <th className="py-2 px-2.5 font-bold">{tr('نام فعالیت', 'Activity Name')}</th>
                <th className="py-2 px-2.5 font-bold text-center">{tr('وضعیت بحرانی', 'Priority')}</th>
                <th className="py-2 px-2.5 font-bold text-center">{tr('شناوری کل', 'Float (h)')}</th>
                <th className="py-2 px-2.5 font-bold text-center">{tr('گرایش / ناحیه', 'Disc / Area')}</th>
                <th className="py-2 px-2.5 font-bold text-center">{tr('باقیمانده / کل (ساعت)', 'Rem / Total')}</th>
                <th className="py-2 px-2.5 font-bold text-center">{tr('واقعی / برنامه', 'Act / Plan')}</th>
                <th className="py-2 px-2.5 font-bold text-center">{tr('پایان مبنا', 'Target Finish')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 print:divide-slate-200">
              {!isLive ? (
                manualUpcomingList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-500">
                      {tr('ردیف دستی ثبت نشده است.', 'No manual watchlist items recorded.')}
                    </td>
                  </tr>
                ) : (
                  manualUpcomingList.map((row) => (
                    <tr key={row.id} data-pdf-row className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-2.5 font-mono-num text-slate-600 dark:text-slate-300 print:text-slate-700">
                        {row.wbs}
                      </td>
                      <td className="py-2 px-2.5 font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                        <div>{row.taskName}</div>
                        {(row.feedsCriticalCount ?? 0) > 0 && (
                          <div className="text-[10px] font-medium text-fuchsia-700 dark:text-fuchsia-300 print:text-fuchsia-800 mt-0.5">
                            {tr(
                              `پیش‌نیاز مستقیم ${toPersianDigits(row.feedsCriticalCount ?? 0)} فعالیت بحرانی`,
                              `Feeds ${row.feedsCriticalCount} critical successor(s)`
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-center">
                        <span className="inline-block px-2 py-0.5 rounded text-[10.5px] font-bold bg-amber-100 text-amber-800">
                          {row.statusLabel}
                        </span>
                      </td>
                      <td className="py-2 px-2.5 text-center tabular-nums font-semibold">
                        {row.totalSlackHours !== undefined ? (
                          <span
                            className={
                              row.totalSlackHours <= 0
                                ? 'text-rose-700 dark:text-rose-400'
                                : row.totalSlackHours <= 20
                                ? 'text-violet-700 dark:text-violet-300'
                                : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            {isEn ? `${row.totalSlackHours}h` : `${toPersianDigits(row.totalSlackHours)} ساعت`}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-center text-[11px] text-slate-600 dark:text-slate-300 print:text-slate-700">
                        {translateDisciplineAny(row.discipline, lang)} · {translateAreaAny(row.area, lang, true)}
                      </td>
                      <td className="py-2 px-2.5 text-center tabular-nums font-bold text-slate-800 dark:text-slate-200 print:text-slate-900">
                        {formatNumberFa(row.remainingHours)} / {formatNumberFa(row.baselineWork)}
                      </td>
                      <td className="py-2 px-2.5 text-center tabular-nums">
                        <span className="font-bold text-slate-900 dark:text-white print:text-slate-900">{row.percentComplete}%</span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="text-slate-500">{row.plannedPercent}%</span>
                      </td>
                      <td className="py-2 px-2.5 text-center tabular-nums text-slate-600 dark:text-slate-300 print:text-slate-700">
                        {isEn ? row.finishDateStr : toPersianDigits(row.finishDateStr)}
                      </td>
                    </tr>
                  ))
                )
              ) : upcomingCriticalItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-500">
                    {tr(
                      'در بازه پیش‌رو مورد بحرانی یا در آستانه بحرانی ثبت نشده است.',
                      'No critical or near-critical tasks flagged in the upcoming lookahead window.'
                    )}
                  </td>
                </tr>
              ) : (
                upcomingCriticalItems.map((item) => {
                  const badge = reasonLabelMap[item.reason];
                  return (
                    <tr key={item.id} data-pdf-row className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-2.5 font-mono-num text-slate-600 dark:text-slate-300 print:text-slate-700">
                        {item.wbs}
                      </td>
                      <td className="py-2 px-2.5 font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                        <div>{item.taskName}</div>
                        {(item.feedsCriticalCount ?? 0) > 0 && (
                          <div className="text-[10px] font-medium text-fuchsia-700 dark:text-fuchsia-300 print:text-fuchsia-800 mt-0.5">
                            {tr(
                              `پیش‌نیاز مستقیم ${toPersianDigits(item.feedsCriticalCount ?? 0)} فعالیت بحرانی`,
                              `Feeds ${item.feedsCriticalCount} critical successor(s)`
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded text-[10.5px] font-bold ${badge.cls}`}>
                          {isEn ? badge.en : badge.fa}
                        </span>
                      </td>
                      <td className="py-2 px-2.5 text-center tabular-nums font-semibold">
                        {item.totalSlackHours !== undefined ? (
                          <span
                            className={
                              item.totalSlackHours <= 0
                                ? 'text-rose-700 dark:text-rose-400'
                                : item.totalSlackHours <= 20
                                ? 'text-violet-700 dark:text-violet-300'
                                : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            {isEn ? `${item.totalSlackHours}h` : `${toPersianDigits(item.totalSlackHours)} ساعت`}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-center text-[11px] text-slate-600 dark:text-slate-300 print:text-slate-700">
                        {translateDisciplineAny(item.discipline, lang)} · {translateAreaAny(item.area, lang, true)}
                      </td>
                      <td className="py-2 px-2.5 text-center tabular-nums font-bold text-slate-800 dark:text-slate-200 print:text-slate-900">
                        {formatNumberFa(item.remainingHours)} / {formatNumberFa(item.baselineWork)}
                      </td>
                      <td className="py-2 px-2.5 text-center tabular-nums">
                        <span className="font-bold text-slate-900 dark:text-white print:text-slate-900">{item.percentComplete}%</span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="text-slate-500">{item.plannedPercent}%</span>
                      </td>
                      <td className="py-2 px-2.5 text-center tabular-nums text-slate-600 dark:text-slate-300 print:text-slate-700">
                        {isEn ? item.finishDateStr : toPersianDigits(item.finishDateStr)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
