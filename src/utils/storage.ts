import { createInitialProjectState } from '../data/seedData';
import type { OverhaulProjectState, OverhaulTask } from '../types/overhaul';

export const STORAGE_KEY = 'nghsco_overhaul_command_center_v5';
export const THEME_STORAGE_KEY = 'nghsco_overhaul_theme_v1';

export function deduplicateTasks(tasks: OverhaulTask[]): OverhaulTask[] {
  const seen = new Set<string>();
  return tasks.map((task, idx) => {
    const rawId = typeof task.id === 'string' ? task.id.trim() : '';
    let id = rawId || `TASK-${idx + 1}`;
    if (seen.has(id)) {
      let suffix = 2;
      while (seen.has(`${id}-${suffix}`)) {
        suffix += 1;
      }
      id = `${id}-${suffix}`;
    }
    seen.add(id);
    return id === task.id ? task : { ...task, id };
  });
}

export function loadProjectState(): OverhaulProjectState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProjectState();
    const parsed = JSON.parse(raw) as Partial<OverhaulProjectState>;
    if (!parsed || !Array.isArray(parsed.tasks) || parsed.tasks.length === 0) {
      return createInitialProjectState();
    }
    const base = createInitialProjectState();
    return {
      ...base,
      ...parsed,
      tasks: deduplicateTasks(parsed.tasks),
      supervisors:
        Array.isArray(parsed.supervisors) && parsed.supervisors.length > 0
          ? parsed.supervisors
          : base.supervisors,
      permitCategories:
        Array.isArray(parsed.permitCategories) && parsed.permitCategories.length > 0
          ? parsed.permitCategories
          : base.permitCategories,
      chartStartDateJalali: parsed.chartStartDateJalali || parsed.startDateJalali || base.chartStartDateJalali,
      dataSheetRows:
        Array.isArray(parsed.dataSheetRows) && parsed.dataSheetRows.length > 0
          ? parsed.dataSheetRows
          : base.dataSheetRows,
      coordinationStages:
        Array.isArray(parsed.coordinationStages) && parsed.coordinationStages.length > 0
          ? parsed.coordinationStages
          : base.coordinationStages,
      dailyProgress:
        Array.isArray(parsed.dailyProgress) && parsed.dailyProgress.length > 0
          ? parsed.dailyProgress
          : base.dailyProgress,
      manpowerLogs:
        Array.isArray(parsed.manpowerLogs) && parsed.manpowerLogs.length > 0
          ? parsed.manpowerLogs
          : base.manpowerLogs,
      issues: Array.isArray(parsed.issues) ? parsed.issues : base.issues,
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : base.achievements,
      directives: Array.isArray(parsed.directives) ? parsed.directives : base.directives,
      customReportConfig: parsed.customReportConfig
        ? {
            ...base.customReportConfig!,
            ...parsed.customReportConfig,
            visibleWidgets: {
              ...base.customReportConfig!.visibleWidgets,
              ...(parsed.customReportConfig.visibleWidgets ?? {}),
            },
            widgetTitles: {
              ...base.customReportConfig!.widgetTitles,
              ...(parsed.customReportConfig.widgetTitles ?? {}),
            },
            widgetOrder:
              Array.isArray(parsed.customReportConfig.widgetOrder) &&
              parsed.customReportConfig.widgetOrder.length > 0
                ? parsed.customReportConfig.widgetOrder
                : base.customReportConfig!.widgetOrder,
          }
        : base.customReportConfig,
    };
  } catch {
    return createInitialProjectState();
  }
}

export function saveProjectState(state: OverhaulProjectState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues safely
  }
}

export function exportProjectBackupJson(state: OverhaulProjectState): string {
  const payload = {
    schemaVersion: '1.0',
    exportedAt: new Date().toISOString(),
    app: 'NGHSCO Overhaul Command Center',
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const fileName = `NGHSCO_Overhaul_Backup_Day${state.currentReportDay}.json`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}

export function parseProjectBackupJson(jsonText: string): OverhaulProjectState {
  const parsed = JSON.parse(jsonText);
  const candidate: Partial<OverhaulProjectState> = parsed?.data ?? parsed;
  if (!candidate || !Array.isArray(candidate.tasks) || candidate.tasks.length === 0) {
    throw new Error('فایل بکاپ JSON معتبر نیست یا شامل لیست فعالیت‌های اورهال نمی‌باشد.');
  }
  const base = createInitialProjectState();
  return {
    ...base,
    ...candidate,
    tasks: deduplicateTasks(candidate.tasks),
    supervisors:
      Array.isArray(candidate.supervisors) && candidate.supervisors.length > 0
        ? candidate.supervisors
        : base.supervisors,
    permitCategories:
      Array.isArray(candidate.permitCategories) && candidate.permitCategories.length > 0
        ? candidate.permitCategories
        : base.permitCategories,
    chartStartDateJalali: candidate.chartStartDateJalali || candidate.startDateJalali || base.chartStartDateJalali,
    dataSheetRows:
      Array.isArray(candidate.dataSheetRows) && candidate.dataSheetRows.length > 0
        ? candidate.dataSheetRows
        : base.dataSheetRows,
    coordinationStages:
      Array.isArray(candidate.coordinationStages) && candidate.coordinationStages.length > 0
        ? candidate.coordinationStages
        : base.coordinationStages,
    dailyProgress:
      Array.isArray(candidate.dailyProgress) && candidate.dailyProgress.length > 0
        ? candidate.dailyProgress
        : base.dailyProgress,
    manpowerLogs:
      Array.isArray(candidate.manpowerLogs) && candidate.manpowerLogs.length > 0
        ? candidate.manpowerLogs
        : base.manpowerLogs,
    issues: Array.isArray(candidate.issues) ? candidate.issues : base.issues,
    achievements: Array.isArray(candidate.achievements) ? candidate.achievements : base.achievements,
    directives: Array.isArray(candidate.directives) ? candidate.directives : base.directives,
    customReportConfig: candidate.customReportConfig
      ? {
          ...base.customReportConfig!,
          ...candidate.customReportConfig,
          visibleWidgets: {
            ...base.customReportConfig!.visibleWidgets,
            ...(candidate.customReportConfig.visibleWidgets ?? {}),
          },
          widgetTitles: {
            ...base.customReportConfig!.widgetTitles,
            ...(candidate.customReportConfig.widgetTitles ?? {}),
          },
        }
      : base.customReportConfig,
  };
}
