import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  BarChart3,
  Cpu,
  FileSpreadsheet,
  FileText,
  FolderCog,
  GitBranch,
  LayoutDashboard,
  Menu,
  Moon,
  PieChart as PieChartIcon,
  Printer,
  SlidersHorizontal,
  Sun,
  Table2,
  Upload,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { createInitialProjectState } from './data/seedData';
import { ATTACHED_EXCEL_DATA_SHEET } from './data/realDataSheet';
import type {
  CoordinationStage,
  CustomReportConfig,
  DailyAchievement,
  DailyDataSheetRow,
  DailyProgressRecord,
  DelayIssueItem,
  Discipline,
  ExecutiveDirective,
  GlobalFilters,
  NavTab,
  OverhaulProjectState,
  OverhaulTask,
  PlantArea,
  SupervisorProfile,
  UserPreferences,
  WorkPermitCategory,
} from './types/overhaul';
import {
  computeAreaBreakdown,
  computeDisciplineBreakdown,
  computeExecutiveKpis,
  computeHeatmapMatrix,
  computeManpowerProductivity,
  computeParetoAnalysis,
  computeSCurveSeries,
} from './utils/analytics';
import { applyDualStartDatesToState } from './utils/baselineBuilder';
import { generateThreeLayerExcelDashboard } from './utils/excelExport';
import {
  AREA_LIST,
  DISCIPLINE_LABELS,
  DISCIPLINE_LIST,
  formatNumberFa,
  setGlobalNumeralSystem,
  toPersianDigits,
} from './utils/format';
import {
  applyUserPreferencesToDom,
  loadUserPreferences,
  saveUserPreferences,
} from './utils/preferences';
import { deduplicateTasks, loadProjectState, saveProjectState } from './utils/storage';
import {
  applyWeatherForecastToState,
  fetchNeyrizWeatherForecast,
  type NeyrizWeatherPayload,
} from './utils/weatherForecast';
import { parseContractorAttendanceCsv } from './utils/manpowerCsv';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ExecutiveOverview } from './components/ExecutiveOverview';
import { CustomExecutiveReport } from './components/CustomExecutiveReport';
import { AnalyticsChartsGallery } from './components/AnalyticsChartsGallery';
import { MatrixAnalytics } from './components/MatrixAnalytics';
import { DataSheetEditor } from './components/DataSheetEditor';
import { CoordinationFlowchart } from './components/CoordinationFlowchart';
import { CriticalPathModule } from './components/CriticalPathModule';
import { ManpowerModule } from './components/ManpowerModule';
import { ParetoDirectivesModule } from './components/ParetoDirectivesModule';
import { ProjectSetupHub } from './components/ProjectSetupHub';
import { AiAnalysisHub } from './components/AiAnalysisHub';
import { PrintExportStudio } from './components/PrintExportStudio';
import { MspImportModal, type MspWizardMode } from './components/MspImportModal';
import { UserSettingsModal, type SettingsModalTab } from './components/UserSettingsModal';
import { BrandLogo } from './components/BrandLogo';
import {
  DigitalSignatureCorner,
  DigitalSignatureMark,
} from './components/DigitalSignatureBadge';

interface NavItemDef {
  id: NavTab;
  group: 'analytics' | 'operations' | 'exports';
  label: string;
  shortDesc: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_GROUPS: Array<{ id: NavItemDef['group']; title: string }> = [
  { id: 'analytics', title: 'پایش و تحلیل مدیریتی' },
  { id: 'operations', title: 'پایه‌گذاری و ویرایش داده‌ها' },
  { id: 'exports', title: 'هوش مصنوعی و خروجی‌ها' },
];

const NAV_ITEMS: NavItemDef[] = [
  { id: 'executive', group: 'analytics', label: 'اتاق فرمان مدیریتی', shortDesc: 'KPIها، دونات و S-Curve', icon: LayoutDashboard },
  { id: 'custom_report', group: 'analytics', label: 'گزارش روزانه سفارشی (PDF)', shortDesc: 'قالب استاندارد قابل ویرایش', icon: FileText },
  { id: 'charts', group: 'analytics', label: 'گالری چارت‌ها و تحلیل بصری', shortDesc: '۸ نمودار زنده مدیریتی', icon: PieChartIcon },
  { id: 'matrix', group: 'analytics', label: 'ماتریس گرایش و ناحیه', shortDesc: 'رادار، واگرایی و Heatmap', icon: BarChart3 },
  { id: 'coordination', group: 'analytics', label: 'تحویل بین‌واحدی و آب‌وهوای سایت', shortDesc: 'هواشناسی نی‌ریز و گیت‌های MC', icon: Workflow },
  { id: 'setup', group: 'operations', label: 'پایه‌گذاری، ناظران و فایل خام', shortDesc: 'MSP Baseline و متغیرها', icon: FolderCog },
  { id: 'datasheet', group: 'operations', label: 'ثبت و ویرایش شیت Data', shortDesc: '۲۹ ستون اکسل روزانه', icon: Table2 },
  { id: 'critical', group: 'operations', label: 'مسیر بحرانی و MSP', shortDesc: 'ویرایش دستی فعالیت‌ها', icon: GitBranch },
  { id: 'manpower', group: 'operations', label: 'نیروی انسانی و پیمانکاران', shortDesc: 'حضور و بهره‌وری', icon: Users },
  { id: 'pareto', group: 'operations', label: 'پارتو مشکلات و مصوبات', shortDesc: 'تاخیرات و مدیرعامل', icon: AlertOctagon },
  { id: 'ai', group: 'exports', label: 'مرکز تحلیل هوش مصنوعی', shortDesc: 'چندمدله + تحلیل آفلاین', icon: Cpu },
  { id: 'studio', group: 'exports', label: 'استودیو PDF و اکسل نموداردار', shortDesc: 'دانلود PDF و اکسل ۳ لایه', icon: Printer },
];

export default function App() {
  const [projectState, setProjectState] = useState<OverhaulProjectState>(() => loadProjectState());
  const [activeTab, setActiveTab] = useState<NavTab>('executive');
  const [filters, setFilters] = useState<GlobalFilters>({
    reportDay: projectState.currentReportDay,
    discipline: 'ALL',
    area: 'ALL',
  });
  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    const prefs = loadUserPreferences();
    setGlobalNumeralSystem(prefs.numeralSystem);
    return prefs;
  });
  const [isMspModalOpen, setIsMspModalOpen] = useState(false);
  const [mspModalMode, setMspModalMode] = useState<MspWizardMode>('daily_sync');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsModalTab>('display');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherMeta, setWeatherMeta] = useState<NeyrizWeatherPayload | null>(null);

  const isDark = preferences.themeMode === 'dark';

  useEffect(() => {
    setGlobalNumeralSystem(preferences.numeralSystem);
    applyUserPreferencesToDom(preferences);
    saveUserPreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    saveProjectState(projectState);
  }, [projectState]);

  const showNotice = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 5000);
  };

  const openMspModal = (mode: MspWizardMode) => {
    setMspModalMode(mode);
    setIsMspModalOpen(true);
  };

  const openSettingsModal = (tab: SettingsModalTab) => {
    setSettingsInitialTab(tab);
    setIsSettingsOpen(true);
  };

  // Pure analytical derivations
  const kpis = useMemo(
    () => computeExecutiveKpis(projectState, filters),
    [projectState, filters]
  );
  const sCurve = useMemo(
    () => computeSCurveSeries(projectState, filters),
    [projectState, filters]
  );
  const disciplineMetrics = useMemo(
    () => computeDisciplineBreakdown(projectState, filters),
    [projectState, filters]
  );
  const areaMetrics = useMemo(
    () => computeAreaBreakdown(projectState, filters),
    [projectState, filters]
  );
  const heatmap = useMemo(
    () => computeHeatmapMatrix(projectState, filters),
    [projectState, filters]
  );
  const pareto = useMemo(
    () => computeParetoAnalysis(projectState.issues, filters),
    [projectState.issues, filters]
  );
  const productivity = useMemo(
    () => computeManpowerProductivity(projectState.manpowerLogs, filters.discipline),
    [projectState.manpowerLogs, filters.discipline]
  );

  // --- State mutation handlers ---
  const handleUpdateProjectMeta = (patch: Partial<OverhaulProjectState>) => {
    setProjectState((prev) => {
      const next = { ...prev, ...patch };
      if (patch.currentReportDay && patch.currentReportDay !== prev.currentReportDay) {
        setFilters((f) => ({ ...f, reportDay: patch.currentReportDay! }));
      }
      return next;
    });
  };

  const handleUpdateSupervisors = (supervisors: SupervisorProfile[]) => {
    setProjectState((prev) => ({ ...prev, supervisors }));
  };

  const handleUpdateDailyProgress = (dailyProgress: DailyProgressRecord[]) => {
    setProjectState((prev) => ({ ...prev, dailyProgress }));
  };

  const handleUpdateDataSheetRows = (rows: DailyDataSheetRow[]) => {
    setProjectState((prev) => ({ ...prev, dataSheetRows: rows }));
  };

  const handleResetDataSheet = () => {
    setProjectState((prev) => ({
      ...prev,
      dataSheetRows: ATTACHED_EXCEL_DATA_SHEET.map((r) => ({ ...r })),
    }));
    showNotice('شیت Data به مقادیر اصلی فایل پیوست (Overhaul_1405_09_21.xml) بازنشانی شد.');
  };

  const handleUpdateCoordinationStages = (stages: CoordinationStage[]) => {
    setProjectState((prev) => ({ ...prev, coordinationStages: stages }));
  };

  const handleUpdatePermitCategories = (permitCategories: WorkPermitCategory[]) => {
    setProjectState((prev) => ({ ...prev, permitCategories }));
  };

  const handleApplyDualStartDates = (chartStartJalali: string, baselineStartJalali: string) => {
    setProjectState((prev) => {
      const next = applyDualStartDatesToState(prev, chartStartJalali, baselineStartJalali);
      setFilters((f) => ({ ...f, reportDay: next.currentReportDay }));
      return next;
    });
    showNotice(
      `بازه نمودارها از ${toPersianDigits(chartStartJalali)} و شروع رسمی Baseline از ${toPersianDigits(baselineStartJalali)} با موفقیت اعمال شد.`
    );
  };

  const handleUpdateTask = (
    taskId: string,
    patch: Partial<OverhaulTask>,
    editedFields: string[]
  ) => {
    setProjectState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const mergedOverrides = Array.from(new Set([...t.overriddenFields, ...editedFields]));
        return {
          ...t,
          ...patch,
          isManualOverride: mergedOverrides.length > 0 || t.isManualOverride,
          overriddenFields: mergedOverrides,
        };
      }),
    }));
    showNotice('تغییرات دستی ثبت شد و تمام شاخص‌های داشبورد به‌روزرسانی شدند.');
  };

  const handleRevertTaskToMsp = (taskId: string) => {
    setProjectState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId || !t.mspOriginal) return t;
        return {
          ...t,
          taskName: t.mspOriginal.taskName,
          wbs: t.mspOriginal.wbs,
          discipline: t.mspOriginal.discipline,
          area: t.mspOriginal.area,
          baselineWork: t.mspOriginal.baselineWork,
          actualWork: t.mspOriginal.actualWork,
          percentComplete: t.mspOriginal.percentComplete,
          plannedPercentAtDay10: t.mspOriginal.plannedPercentAtDay10,
          critical: t.mspOriginal.critical,
          resourceNames: t.mspOriginal.resourceNames,
          isManualOverride: false,
          overriddenFields: [],
        };
      }),
    }));
    showNotice('مقدار ردیف با موفقیت به داده اصلی MS Project بازگردانی شد.');
  };

  const handleAddTask = (task: OverhaulTask) => {
    setProjectState((prev) => ({
      ...prev,
      tasks: deduplicateTasks([task, ...prev.tasks]),
    }));
    showNotice(`فعالیت جدید «${task.taskName}» به برنامه اضافه شد.`);
  };

  const handleDeleteTask = (taskId: string) => {
    setProjectState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
    showNotice('فعالیت از جدول حذف و محاسبات به‌روزرسانی شد.');
  };

  const handleConfirmMspImport = (importedTasks: OverhaulTask[], fileName: string) => {
    const cleanTasks = deduplicateTasks(importedTasks);
    setProjectState((prev) => ({
      ...prev,
      tasks: cleanTasks,
      mspFileName: fileName,
      lastMspSyncAt: `${prev.dailyProgress.find((d) => d.day === prev.currentReportDay)?.dateJalali ?? prev.startDateJalali} — همگام‌سازی زنده`,
    }));
    showNotice(
      `فایل «${fileName}» با ${formatNumberFa(cleanTasks.length)} فعالیت با موفقیت وارد و همگام‌سازی شد.`
    );
  };

  const handleConfirmFullMspSync = (nextState: OverhaulProjectState) => {
    const cleanTasks = deduplicateTasks(nextState.tasks);
    const finalized: OverhaulProjectState = { ...nextState, tasks: cleanTasks };
    setProjectState(finalized);
    setFilters((f) => ({ ...f, reportDay: finalized.currentReportDay }));
    showNotice(
      `کل داشبورد (${formatNumberFa(cleanTasks.length)} فعالیت، S-Curve و شیت Data) با فایل «${finalized.mspFileName}» تا روز ${toPersianDigits(finalized.currentReportDay)} همگام‌سازی شد.`
    );
  };

  const handleConfirmFreshBaseline = (freshState: OverhaulProjectState) => {
    setProjectState(freshState);
    setFilters({
      reportDay: freshState.currentReportDay,
      discipline: 'ALL',
      area: 'ALL',
    });
    showNotice(
      `پروژه جدید «${freshState.projectName}» از فایل MSP Baseline (${freshState.mspFileName}) با ${formatNumberFa(freshState.tasks.length)} فعالیت از ابتدا پایه‌گذاری شد.`
    );
  };

  const handleApplyImportedWorkbook = (nextState: OverhaulProjectState) => {
    setProjectState({ ...nextState, tasks: deduplicateTasks(nextState.tasks) });
    setFilters({
      reportDay: nextState.currentReportDay,
      discipline: 'ALL',
      area: 'ALL',
    });
  };

  const handleUpdateAttendance = (
    day: number,
    contractorId: string,
    actualHeadcount: number,
    loggedManHours: number
  ) => {
    setProjectState((prev) => ({
      ...prev,
      manpowerLogs: prev.manpowerLogs.map((log) =>
        log.day !== day
          ? log
          : {
              ...log,
              entries: log.entries.map((entry) =>
                entry.contractorId !== contractorId
                  ? entry
                  : { ...entry, actualHeadcount, loggedManHours }
              ),
            }
      ),
    }));
  };

  const handleImportManpowerCsv = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const projectDates = projectState.dailyProgress.map((d) => ({
        day: d.day,
        dateJalali: d.dateJalali,
      }));
      const parsed = parseContractorAttendanceCsv(buf, projectDates);
      setProjectState((prev) => {
        const prevByDay = new Map(prev.manpowerLogs.map((l) => [l.day, l]));
        const parsedDays = new Set(parsed.logs.map((l) => l.day));
        const mergedParsed = parsed.logs.map((pl) => {
          const existing = prevByDay.get(pl.day);
          if (!existing) return pl;
          const prevHrsMap = new Map(
            existing.entries.map((e) => [e.contractorId, e.loggedManHours])
          );
          return {
            ...pl,
            entries: pl.entries.map((e) => ({
              ...e,
              loggedManHours: prevHrsMap.get(e.contractorId) ?? e.loggedManHours,
            })),
          };
        });
        const untouchedDays = prev.manpowerLogs.filter((l) => !parsedDays.has(l.day));
        const combined = [...untouchedDays, ...mergedParsed].sort((a, b) => a.day - b.day);
        return {
          ...prev,
          manpowerLogs: combined,
        };
      });
      showNotice(
        `آمار ${formatNumberFa(parsed.contractors.length)} پیمانکار و واحد سازمانی در ${formatNumberFa(parsed.logs.length)} روز از فایل «${file.name}» بارگذاری شد.`
      );
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'خطا در خواندن فایل آمار نیروی انسانی.'
      );
    }
  };

  const handleAutoFillManHours = (day: number) => {
    setProjectState((prev) => ({
      ...prev,
      manpowerLogs: prev.manpowerLogs.map((log) =>
        log.day !== day
          ? log
          : {
              ...log,
              entries: log.entries.map((entry) => ({
                ...entry,
                loggedManHours: Math.round(entry.actualHeadcount * 8.5),
              })),
            }
      ),
    }));
    showNotice(`نفر-ساعت روز ${toPersianDigits(day)} بر اساس ۸.۵ ساعت به‌ازای هر نفر محاسبه شد.`);
  };

  const handleUpdateCustomReportConfig = (nextConfig: CustomReportConfig) => {
    setProjectState((prev) => ({ ...prev, customReportConfig: nextConfig }));
  };

  const handleAddAchievement = (ach: DailyAchievement) => {
    setProjectState((prev) => ({ ...prev, achievements: [ach, ...prev.achievements] }));
    showNotice('دستاورد فنی جدید ثبت شد.');
  };

  const handleDeleteAchievement = (id: string) => {
    setProjectState((prev) => ({
      ...prev,
      achievements: prev.achievements.filter((a) => a.id !== id),
    }));
  };

  const handleAddIssue = (issue: DelayIssueItem) => {
    setProjectState((prev) => ({ ...prev, issues: [issue, ...prev.issues] }));
    showNotice('مورد تاخیر جدید به فهرست ریسک‌ها و نمودار پارتو اضافه شد.');
  };

  const handleDeleteIssue = (id: string) => {
    setProjectState((prev) => ({ ...prev, issues: prev.issues.filter((i) => i.id !== id) }));
  };

  const handleToggleIssueStatus = (id: string) => {
    setProjectState((prev) => ({
      ...prev,
      issues: prev.issues.map((i) => {
        if (i.id !== id) return i;
        const next =
          i.status === 'open' ? 'mitigating' : i.status === 'mitigating' ? 'resolved' : 'open';
        return { ...i, status: next };
      }),
    }));
  };

  const handleAddDirective = (dir: ExecutiveDirective) => {
    setProjectState((prev) => ({ ...prev, directives: [dir, ...prev.directives] }));
    showNotice('مصوبه جدید در کارتابل مدیرعامل ثبت شد.');
  };

  const handleToggleDirective = (id: string) => {
    setProjectState((prev) => ({
      ...prev,
      directives: prev.directives.map((d) =>
        d.id === id ? { ...d, resolved: !d.resolved } : d
      ),
    }));
  };

  const handleDeleteDirective = (id: string) => {
    setProjectState((prev) => ({
      ...prev,
      directives: prev.directives.filter((d) => d.id !== id),
    }));
  };

  const handleQuickExcelDownload = async () => {
    setDownloadingExcel(true);
    try {
      const fn = await generateThreeLayerExcelDashboard(projectState, filters);
      showNotice(`فایل اکسل داشبورد نموداردار ۳ لایه (${fn}) تولید و دانلود شد.`);
    } catch {
      showNotice('خطا در تولید فایل اکسل.');
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleRefreshWeather = async (customUrl?: string) => {
    setWeatherLoading(true);
    try {
      const startJalali = projectState.chartStartDateJalali || projectState.startDateJalali;
      const payload = await fetchNeyrizWeatherForecast(
        startJalali,
        projectState.totalDurationDays,
        customUrl
      );
      setProjectState((prev) => applyWeatherForecastToState(prev, payload));
      setWeatherMeta(payload);
      showNotice(
        `آب‌وهوا و پیش‌بینی سایت نی‌ریز تا پایان پروژه (${formatNumberFa(payload.days.length)} روز) از ${payload.sourceLabel} به‌روزرسانی شد.`
      );
    } catch {
      showNotice('خطا در دریافت داده‌های آنلاین هواشناسی؛ پیش‌بینی اقلیمی حفظ شد.');
    } finally {
      setWeatherLoading(false);
    }
  };

  const handleResetToSeed = () => {
    const fresh = createInitialProjectState();
    setProjectState(fresh);
    setFilters({ reportDay: fresh.currentReportDay, discipline: 'ALL', area: 'ALL' });
    showNotice('تمامی داده‌ها به نسخه مرجع اورهال زمستان ۱۴۰۵ بازنشانی شد.');
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];
  const activeDayDate =
    projectState.dailyProgress.find((d) => d.day === filters.reportDay)?.dateJalali ??
    projectState.startDateJalali;

  const numeralRenderKey = preferences.numeralSystem;

  const renderGroupedNav = (onSelect?: () => void) => (
    <div className="space-y-4">
      {NAV_GROUPS.map((grp) => {
        const items = NAV_ITEMS.filter((i) => i.group === grp.id);
        return (
          <div key={grp.id}>
            <div className="px-3 mb-1.5 text-[10px] font-bold tracking-wide text-slate-400 dark:text-slate-500">
              {grp.title}
            </div>
            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      onSelect?.();
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-right transition-colors cursor-pointer ${
                      active
                        ? 'nav-accent-active font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-medium'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs whitespace-nowrap truncate">{item.label}</div>
                      <div className="text-[10px] opacity-70 truncate mt-0.5 font-normal">
                        {item.shortDesc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      key={numeralRenderKey}
      className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      {/* Desktop Sidebar Navigation (RTL right-hand rail) */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-68 lg:shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen">
        {/* Brand Block */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <BrandLogo imgClassName="h-9 w-auto object-contain" framed />
          <div className="min-w-0">
            <div className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
              NGHSCO Command
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug truncate">
              {projectState.plantUnit}
            </div>
          </div>
        </div>

        {/* Grouped Navigation Links */}
        <nav aria-label="ناوبری اصلی داشبورد" className="flex-1 p-2.5 overflow-y-auto">
          {renderGroupedNav()}
        </nav>

        {/* Bottom Sidebar Utility Action */}
        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            type="button"
            disabled={downloadingExcel}
            onClick={handleQuickExcelDownload}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
            {downloadingExcel ? 'در حال ساخت اکسل...' : 'اکسل داشبورد نموداردار (.xlsx)'}
          </button>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 text-center truncate tabular-nums">
            {projectState.mspFileName}
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandLogo imgClassName="h-7 w-auto object-contain" framed />
                <span className="text-sm font-extrabold truncate">NGHSCO Command</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="بستن منو"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 overflow-y-auto">
              {renderGroupedNav(() => setMobileMenuOpen(false))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Header */}
        <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 h-15 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="باز کردن منوی ناوبری"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <BrandLogo
              imgClassName="h-7 w-auto object-contain"
              framed
              className="lg:hidden"
            />
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500 whitespace-nowrap truncate max-w-[220px]">
                {projectState.projectName}
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                /
              </span>
              <h1 className="font-bold text-slate-900 dark:text-white truncate">
                {activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton onNotify={showNotice} />
            <button
              type="button"
              onClick={() => openSettingsModal('display')}
              aria-label="تنظیمات کاربری"
              title="تنظیمات کاربری و راهنمای سرور هوش مصنوعی"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden md:inline">تنظیمات</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setPreferences((p) => ({
                  ...p,
                  themeMode: p.themeMode === 'dark' ? 'light' : 'dark',
                }))
              }
              aria-label={isDark ? 'تغییر به تم روشن مدیریتی' : 'تغییر به حالت جلسه تاریک'}
              title={isDark ? 'تم روشن مدیریتی' : 'حالت نمایش جلسه (تاریک)'}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isDark ? 'تم روشن' : 'حالت جلسه'}</span>
            </button>
            <button
              type="button"
              onClick={() => openMspModal('daily_sync')}
              title="بارگذاری فایل خروجی MS Project (.xml / .xlsx / .csv) برای همگام‌سازی روزانه یا شروع پروژه جدید"
              className="btn-accent inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              بارگذاری XML / اکسل MSP
            </button>
          </div>
        </header>

        {/* Global Workspace Filter Toolbar */}
        <div className="no-print border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="global-day-select" className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  روز گزارش:
                </label>
                <select
                  id="global-day-select"
                  value={filters.reportDay}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, reportDay: Number(e.target.value) }))
                  }
                  className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white tabular-nums"
                >
                  {projectState.dailyProgress.map((d) => (
                    <option key={d.day} value={d.day}>
                      روز {toPersianDigits(d.day)} ({toPersianDigits(d.dateJalali)})
                      {d.day === projectState.currentReportDay ? ' — جاری' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="global-disc-select" className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  گرایش:
                </label>
                <select
                  id="global-disc-select"
                  value={filters.discipline}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, discipline: e.target.value as Discipline | 'ALL' }))
                  }
                  className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="ALL">همه گرایش‌ها (۴ گرایش)</option>
                  {DISCIPLINE_LIST.map((d) => (
                    <option key={d} value={d}>
                      {DISCIPLINE_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="global-area-select" className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  ناحیه:
                </label>
                <select
                  id="global-area-select"
                  value={filters.area}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, area: e.target.value as PlantArea | 'ALL' }))
                  }
                  className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="ALL">همه نواحی (Core / MHU / Utility)</option>
                  {AREA_LIST.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              {(filters.discipline !== 'ALL' ||
                filters.area !== 'ALL' ||
                filters.reportDay !== projectState.currentReportDay) && (
                <button
                  type="button"
                  onClick={() =>
                    setFilters({
                      reportDay: projectState.currentReportDay,
                      discipline: 'ALL',
                      area: 'ALL',
                    })
                  }
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
                >
                  بازنشانی فیلترها
                </button>
              )}
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center gap-2">
              <span>تاریخ گزارش: {toPersianDigits(activeDayDate)}</span>
              <span aria-hidden="true">·</span>
              <span>حجم کار WBS: {formatNumberFa(kpis.totalBaselineHours)} نفر-ساعت</span>
            </div>
          </div>
        </div>

        {/* Action Toast Feedback */}
        {toastMsg && (
          <div
            role="status"
            aria-live="polite"
            className="no-print mx-4 sm:mx-6 mt-4 px-4 py-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3"
          >
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              aria-label="بستن پیام"
              className="text-emerald-700 dark:text-emerald-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Module Workspace */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'executive' && (
            <ExecutiveOverview
              state={projectState}
              filters={filters}
              kpis={kpis}
              sCurve={sCurve}
              isDark={isDark}
              chartAnimations={preferences.chartAnimations}
              onNavigateCritical={() => setActiveTab('critical')}
              onNavigateDataSheet={() => setActiveTab('datasheet')}
              onNavigateCoordination={() => setActiveTab('coordination')}
              onNavigatePermits={() => setActiveTab('coordination')}
              onRefreshWeather={() => handleRefreshWeather()}
              weatherLoading={weatherLoading}
            />
          )}

          {activeTab === 'custom_report' && (
            <CustomExecutiveReport
              state={projectState}
              filters={filters}
              onUpdateConfig={handleUpdateCustomReportConfig}
              onOpenMspImport={() => openMspModal('daily_sync')}
              onNotify={showNotice}
            />
          )}

          {activeTab === 'charts' && (
            <AnalyticsChartsGallery
              state={projectState}
              filters={filters}
              sCurve={sCurve}
              disciplines={disciplineMetrics}
              areas={areaMetrics}
              pareto={pareto}
              productivity={productivity}
              isDark={isDark}
              chartAnimations={preferences.chartAnimations}
              onNotify={showNotice}
            />
          )}

          {activeTab === 'matrix' && (
            <MatrixAnalytics
              disciplines={disciplineMetrics}
              areas={areaMetrics}
              heatmap={heatmap}
              dataSheetRows={projectState.dataSheetRows}
              filters={filters}
              isDark={isDark}
              chartAnimations={preferences.chartAnimations}
              onSelectCellFilter={(discipline, area) =>
                setFilters((f) => ({ ...f, discipline, area }))
              }
            />
          )}

          {activeTab === 'datasheet' && (
            <DataSheetEditor
              rows={projectState.dataSheetRows}
              onChangeRows={handleUpdateDataSheetRows}
              onResetToAttachedExcel={handleResetDataSheet}
            />
          )}

          {activeTab === 'coordination' && (
            <CoordinationFlowchart
              stages={projectState.coordinationStages}
              permitCategories={projectState.permitCategories}
              dailyProgress={projectState.dailyProgress}
              currentReportDay={filters.reportDay}
              weatherMeta={weatherMeta}
              weatherLoading={weatherLoading}
              onRefreshWeather={handleRefreshWeather}
              onChangeStages={handleUpdateCoordinationStages}
              onChangePermits={handleUpdatePermitCategories}
            />
          )}

          {activeTab === 'setup' && (
            <ProjectSetupHub
              state={projectState}
              onUpdateProjectMeta={handleUpdateProjectMeta}
              onUpdateSupervisors={handleUpdateSupervisors}
              onUpdateDailyProgress={handleUpdateDailyProgress}
              onApplyDualStartDates={handleApplyDualStartDates}
              onApplyImportedWorkbook={handleApplyImportedWorkbook}
              onOpenFreshBaselineModal={() => openMspModal('fresh_baseline')}
              onNotify={showNotice}
            />
          )}

          {activeTab === 'critical' && (
            <CriticalPathModule
              tasks={projectState.tasks}
              achievements={projectState.achievements}
              filters={filters}
              currentReportDay={projectState.currentReportDay}
              onUpdateTask={handleUpdateTask}
              onRevertTaskToMsp={handleRevertTaskToMsp}
              onAddTask={handleAddTask}
              onDeleteTask={handleDeleteTask}
              onAddAchievement={handleAddAchievement}
              onDeleteAchievement={handleDeleteAchievement}
              onOpenMspImport={() => openMspModal('daily_sync')}
            />
          )}

          {activeTab === 'manpower' && (
            <ManpowerModule
              manpowerLogs={projectState.manpowerLogs}
              productivity={productivity}
              filters={filters}
              currentReportDay={projectState.currentReportDay}
              isDark={isDark}
              chartAnimations={preferences.chartAnimations}
              onUpdateAttendance={handleUpdateAttendance}
              onImportManpowerCsv={handleImportManpowerCsv}
              onAutoFillManHours={handleAutoFillManHours}
            />
          )}

          {activeTab === 'pareto' && (
            <ParetoDirectivesModule
              pareto={pareto}
              issues={projectState.issues}
              directives={projectState.directives}
              executiveSummaryNote={projectState.executiveSummaryNote}
              currentReportDay={projectState.currentReportDay}
              isDark={isDark}
              chartAnimations={preferences.chartAnimations}
              onAddIssue={handleAddIssue}
              onDeleteIssue={handleDeleteIssue}
              onToggleIssueStatus={handleToggleIssueStatus}
              onUpdateExecutiveNote={(note) =>
                setProjectState((prev) => ({ ...prev, executiveSummaryNote: note }))
              }
              onAddDirective={handleAddDirective}
              onToggleDirective={handleToggleDirective}
              onDeleteDirective={handleDeleteDirective}
            />
          )}

          {activeTab === 'ai' && (
            <AiAnalysisHub
              state={projectState}
              filters={filters}
              onApplyToExecutiveNote={(note) => {
                setProjectState((prev) => ({ ...prev, executiveSummaryNote: note }));
                showNotice('متن تحلیل در یادداشت مدیریتی و گزارش PDF یک‌صفحه‌ای مدیرعامل ثبت شد.');
              }}
              onOpenAiSettings={() => openSettingsModal('ai_server')}
            />
          )}

          {activeTab === 'studio' && (
            <PrintExportStudio
              state={projectState}
              filters={filters}
              kpis={kpis}
              sCurve={sCurve}
              disciplines={disciplineMetrics}
              areas={areaMetrics}
              heatmap={heatmap}
              pareto={pareto}
              productivity={productivity}
              onImportJsonBackup={(restored) => {
                setProjectState(restored);
                setFilters({
                  reportDay: restored.currentReportDay,
                  discipline: 'ALL',
                  area: 'ALL',
                });
              }}
              onResetToSeed={handleResetToSeed}
              onNotify={showNotice}
            />
          )}
        </main>

        {/* Quiet Standard Platform Attribution Footer */}
        <footer className="no-print border-t border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-6 py-3 mt-4 max-w-[1440px] w-full mx-auto flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2.5">
            <BrandLogo imgClassName="h-6 w-auto object-contain" framed />
            <span>مجتمع فولاد غدیر نی‌ریز (NGHSCO) · سامانه یکپارچه مدیریت تعمیرات اساسی PERED</span>
          </div>
          <div className="flex items-center gap-2">
            <span>طراحی و مهندسی سامانه:</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200" dir="ltr">
              Masoud A.
            </span>
            <DigitalSignatureMark size={22} variant="auto" />
          </div>
        </footer>
      </div>

      {/* MSP Import & Baseline Fresh Start Wizard Modal */}
      <MspImportModal
        isOpen={isMspModalOpen}
        initialMode={mspModalMode}
        projectState={projectState}
        onClose={() => setIsMspModalOpen(false)}
        onConfirmImport={handleConfirmMspImport}
        onConfirmFullSync={handleConfirmFullMspSync}
        onConfirmFreshBaseline={handleConfirmFreshBaseline}
      />

      {/* Standard & Advanced User Settings + Server AI Guide Modal */}
      <UserSettingsModal
        open={isSettingsOpen}
        initialTab={settingsInitialTab}
        preferences={preferences}
        onChange={setPreferences}
        onClose={() => setIsSettingsOpen(false)}
      />

      <DigitalSignatureCorner />
      <OfflineIndicator />
    </div>
  );
}
