export type Discipline = 'Mechanical' | 'Electrical' | 'Instrumentation' | 'Refractory';

export type PlantArea = 'Core' | 'MHU' | 'Utility';

export type TaskStatus = 'completed' | 'on_track' | 'attention' | 'delayed' | 'halted';

export type NavTab =
  | 'executive'
  | 'matrix'
  | 'critical'
  | 'manpower'
  | 'pareto'
  | 'studio';

export type PrintTemplateId =
  | 'ceo_flash_a4_landscape'
  | 'full_technical_daily'
  | 'manpower_contractor'
  | 'clean_data_export';

export interface MspOriginalSnapshot {
  taskName: string;
  wbs: string;
  discipline: Discipline;
  area: PlantArea;
  baselineWork: number;
  actualWork: number;
  percentComplete: number;
  plannedPercentAtDay10: number;
  startDay: number;
  finishDay: number;
  critical: boolean;
  resourceNames: string;
}

export interface OverhaulTask {
  id: string;
  wbs: string;
  taskName: string;
  discipline: Discipline;
  area: PlantArea;
  baselineWork: number; // Man-hours
  actualWork: number; // Man-hours executed to date
  percentComplete: number; // 0 - 100
  plannedPercentAtDay10: number; // 0 - 100 baseline plan at report day 10
  startDay: number; // 1..18
  finishDay: number; // 1..18
  startDateStr: string; // Jalali date e.g. 1405/10/01
  finishDateStr: string;
  critical: boolean;
  status: TaskStatus;
  responsible: string;
  resourceNames: string;
  delayReason: string;
  correctiveAction: string;
  isManualOverride: boolean;
  overriddenFields: string[];
  mspOriginal?: MspOriginalSnapshot;
}

export interface DailyProgressRecord {
  day: number; // 1..18
  dateJalali: string;
  baselineCumPct: number; // 0..100
  revisedCumPct: number; // 0..100
  actualCumPct: number | null; // null for future days
  dailyPlannedHours: number;
  dailyActualHours: number | null;
  weatherCondition: string;
  tempMin: number;
  tempMax: number;
  windSpeedKmh: number;
  incidents: number;
  nearMisses: number;
  safeDaysStreak: number;
}

export interface ContractorAttendance {
  contractorId: string;
  name: string;
  type: 'contractor' | 'internal';
  discipline: Discipline | 'General';
  plannedHeadcount: number;
  actualHeadcount: number;
  loggedManHours: number;
}

export interface DailyManpowerLog {
  day: number;
  dateJalali: string;
  entries: ContractorAttendance[];
}

export interface DelayIssueItem {
  id: string;
  category: string;
  title: string;
  discipline: Discipline;
  area: PlantArea;
  impactHours: number; // Man-hours lost / delay impact
  severity: 'critical' | 'high' | 'medium';
  status: 'open' | 'mitigating' | 'resolved';
  owner: string;
  mitigationPlan: string;
  reportedDay: number;
}

export interface DailyAchievement {
  id: string;
  day: number;
  area: PlantArea;
  discipline: Discipline;
  title: string;
  impactNote: string;
}

export interface ExecutiveDirective {
  id: string;
  priority: 'urgent' | 'high' | 'normal';
  topic: string;
  decisionRequired: string;
  owner: string;
  dueDate: string;
  resolved: boolean;
}

export interface OverhaulProjectState {
  projectName: string;
  plantUnit: string;
  overhaulCycle: string;
  totalDurationDays: number;
  currentReportDay: number; // Default 10
  lastMspSyncAt: string;
  mspFileName: string;
  tasks: OverhaulTask[];
  dailyProgress: DailyProgressRecord[];
  manpowerLogs: DailyManpowerLog[];
  issues: DelayIssueItem[];
  achievements: DailyAchievement[];
  directives: ExecutiveDirective[];
  executiveSummaryNote: string;
}

export interface GlobalFilters {
  reportDay: number;
  discipline: Discipline | 'ALL';
  area: PlantArea | 'ALL';
}

export type MspCanonicalField =
  | 'taskName'
  | 'wbs'
  | 'discipline'
  | 'area'
  | 'baselineWork'
  | 'actualWork'
  | 'percentComplete'
  | 'start'
  | 'finish'
  | 'critical'
  | 'resourceNames';

export type ColumnMapping = Record<MspCanonicalField, string>;

export interface MspImportPreview {
  fileName: string;
  fileType: 'xlsx' | 'csv' | 'xml';
  headers: string[];
  rawRows: Record<string, unknown>[];
  suggestedMapping: ColumnMapping;
}
