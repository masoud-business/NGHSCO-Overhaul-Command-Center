export type Discipline = 'Mechanical' | 'Electrical' | 'Instrumentation' | 'Refractory';

export type PlantArea = 'Core' | 'MHU' | 'Utility';

export type TaskStatus = 'completed' | 'on_track' | 'attention' | 'delayed' | 'halted';

export type NavTab =
  | 'executive'
  | 'custom_report'
  | 'charts'
  | 'matrix'
  | 'datasheet'
  | 'coordination'
  | 'critical'
  | 'manpower'
  | 'pareto'
  | 'setup'
  | 'ai'
  | 'studio';

export type PrintTemplateId =
  | 'ceo_flash_a4_landscape'
  | 'full_technical_daily'
  | 'manpower_contractor'
  | 'clean_data_export';

export type AccentThemeId = 'cobalt' | 'emerald' | 'amber' | 'indigo' | 'slate';
export type FontFamilySetting = 'vazirmatn' | 'tahoma' | 'system';
export type FontScaleSetting = 'compact' | 'standard' | 'large' | 'presentation';
export type ThemeModeSetting = 'light' | 'dark' | 'high_contrast';
export type NumeralSystemSetting = 'persian' | 'latin';
export type TableDensitySetting = 'comfortable' | 'compact';
export type PlatformLanguage = 'fa' | 'en';

export interface UserPreferences {
  language: PlatformLanguage;
  themeMode: ThemeModeSetting;
  accent: AccentThemeId;
  fontFamily: FontFamilySetting;
  fontScale: FontScaleSetting;
  numeralSystem: NumeralSystemSetting;
  tableDensity: TableDensitySetting;
  chartAnimations: boolean;
}

/**
 * Exact row structure mirroring EVERY column of the daily Data sheet
 * (synced with Overhaul_1405_09_21.xml) for 100% manual registration and editing.
 */
export interface DailyDataSheetRow {
  day: number;
  dateJalali: string;
  // Actual cumulative man-hours
  overhaulActualHrs: number | null;
  mechanicalActualHrs: number | null;
  electricalActualHrs: number | null;
  instrumentationActualHrs: number | null;
  refractoryActualHrs: number | null;
  coreActualHrs: number | null;
  mhuActualHrs: number | null;
  utilityActualHrs: number | null;
  // Actual cumulative %
  overhaulActualPct: number | null;
  mechanicalActualPct: number | null;
  electricalActualPct: number | null;
  instrumentationActualPct: number | null;
  refractoryActualPct: number | null;
  coreActualPct: number | null;
  mhuActualPct: number | null;
  utilityActualPct: number | null;
  // Planned cumulative man-hours
  overhaulPlanHrs: number;
  mechanicalPlanHrs: number;
  electricalPlanHrs: number;
  instrumentationPlanHrs: number;
  refractoryPlanHrs: number;
  corePlanHrs: number;
  mhuPlanHrs: number;
  utilityPlanHrs: number;
  // Planned cumulative %
  overhaulPlanPct: number;
  overhaulPlanFixPct: number;
  // Site weather
  minTemp: number | null;
  maxTemp: number | null;
  weather: string;
}

export interface CoordinationStage {
  id: string;
  order: number;
  title: string;
  shortTitle: string;
  leadDiscipline: Discipline | 'Operations' | 'HSE';
  area: PlantArea | 'All';
  progressPct: number;
  status: 'completed' | 'active' | 'at_risk' | 'pending';
  activePermits: number;
  handoffFrom: string;
  handoffTo: string;
  coordinator: string;
  blockerNote: string;
}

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
  baselineWork: number;
  actualWork: number;
  percentComplete: number;
  plannedPercentAtDay10: number;
  startDay: number;
  finishDay: number;
  startDateStr: string;
  finishDateStr: string;
  critical: boolean;
  status: TaskStatus;
  responsible: string;
  resourceNames: string;
  delayReason: string;
  correctiveAction: string;
  isManualOverride: boolean;
  overriddenFields: string[];
  /** Total float/slack in working hours parsed from MS Project XML (<TotalSlack>) */
  totalSlackHours?: number;
  /** Free float/slack in working hours parsed from MS Project XML (<FreeSlack>) */
  freeSlackHours?: number;
  /** Count of direct incomplete critical successors that depend on this task */
  feedsCriticalCount?: number;
  /** Total direct incomplete downstream successor links */
  downstreamCount?: number;
  /** MS Project task-level baseline dates when present (<Baseline><Start>/<Finish>) */
  baselineStartDay?: number;
  baselineFinishDay?: number;
  mspOriginal?: MspOriginalSnapshot;
}

export interface DailyProgressRecord {
  day: number;
  dateJalali: string;
  baselineCumPct: number;
  revisedCumPct: number;
  actualCumPct: number | null;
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
  receiverName?: string;
  activityDescription?: string;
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
  impactHours: number;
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

export interface SupervisorProfile {
  id: string;
  code: string;
  fullName: string;
  roleTitle: string;
  discipline:
    | Discipline
    | 'Operations'
    | 'HSE'
    | 'Planning'
    | 'Management'
    | 'Technical'
    | 'General Services';
  area: PlantArea | 'All';
  shift: 'روزکار' | 'شیفت A' | 'شیفت B' | 'شیفت C' | 'شیفت D' | 'شب‌کار' | 'مقیم ۲۴ ساعته';
  phone: string;
  notes: string;
}

export interface WorkPermitCategory {
  id: string;
  typeName: string;
  nature: string;
  activeCount: number;
  issuedToday: number;
  closedCount: number;
  notes: string;
}

export type CustomReportWidgetId =
  | 'scurve'
  | 'disc_gauges'
  | 'daily_variance'
  | 'disc_volume'
  | 'area_bars'
  | 'risks_donut'
  | 'key_activities';

export interface CustomReportKeyActivity {
  id: string;
  title: string;
  progressPct: number;
  linkedTaskId?: string;
}

export interface CustomReportRiskItem {
  id: string;
  label: string;
  sharePct: number;
  color: string;
}

export interface CustomReportDisciplineOverride {
  key: Discipline;
  actualPct: number;
  actualHrs: number;
  planHrs: number;
}

export interface CustomReportAreaOverride {
  key: PlantArea;
  actualHrs: number;
  forecastTotalHrs: number;
}

export interface CustomReportChartPointOverride {
  day: number;
  dateJalali: string;
  planPct: number;
  actualPct: number | null;
  variance: number | null;
}

export interface CustomReportUpcomingOverride {
  id: string;
  wbs: string;
  taskName: string;
  discipline: Discipline;
  area: PlantArea;
  remainingHours: number;
  baselineWork: number;
  percentComplete: number;
  plannedPercent: number;
  finishDateStr: string;
  statusLabel: string;
  totalSlackHours?: number;
  feedsCriticalCount?: number;
}

export interface CustomReportExportSections {
  includeMainSheet: boolean;
  includeUpcomingAttention: boolean;
  includeAiLookahead: boolean;
}

export interface CustomReportConfig {
  reportTitle: string;
  companySubtitle: string;
  dateLabel: string;
  reportDateText: string;
  dataSourceMode: 'live_sync' | 'custom_override';
  headerBgColor: string;
  accentGreenColor: string;
  visibleWidgets: Record<CustomReportWidgetId, boolean>;
  widgetOrder: CustomReportWidgetId[];
  widgetTitles: Record<CustomReportWidgetId, string>;
  manualOverhaulPct: number;
  manualPlannedPct?: number;
  manualVariancePct?: number;
  manualCumulativeHours: number;
  manualTempMax: number;
  manualTempMin: number;
  manualDisciplines?: CustomReportDisciplineOverride[];
  manualAreas?: CustomReportAreaOverride[];
  manualChartPoints?: CustomReportChartPointOverride[];
  manualUpcomingItems?: CustomReportUpcomingOverride[];
  exportSections?: CustomReportExportSections;
  keyActivities: CustomReportKeyActivity[];
  dailyRisks: CustomReportRiskItem[];
}

export interface OverhaulProjectState {
  projectName: string;
  plantUnit: string;
  overhaulCycle: string;
  chartStartDateJalali?: string;
  startDateJalali: string;
  overhaulManager: string;
  planningLead: string;
  hseLead: string;
  totalDurationDays: number;
  currentReportDay: number;
  lastMspSyncAt: string;
  mspFileName: string;
  supervisors: SupervisorProfile[];
  permitCategories: WorkPermitCategory[];
  dataSheetRows: DailyDataSheetRow[];
  coordinationStages: CoordinationStage[];
  tasks: OverhaulTask[];
  dailyProgress: DailyProgressRecord[];
  manpowerLogs: DailyManpowerLog[];
  issues: DelayIssueItem[];
  achievements: DailyAchievement[];
  directives: ExecutiveDirective[];
  executiveSummaryNote: string;
  customReportConfig?: CustomReportConfig;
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

export interface MspXmlResourceSummary {
  name: string;
  group: string;
  maxUnits: number;
  totalWorkHours: number;
}

export interface MspImportPreview {
  fileName: string;
  fileType: 'xlsx' | 'csv' | 'xml';
  headers: string[];
  rawRows: Record<string, unknown>[];
  suggestedMapping: ColumnMapping;
  projectMeta?: {
    projectName?: string;
    startDateJalali?: string;
    finishDateJalali?: string;
    statusDateJalali?: string;
    detectedReportDay?: number;
    totalDurationDays?: number;
    totalBaselineHours?: number;
    totalActualHours?: number;
    milestoneCount?: number;
    criticalCount?: number;
    deactivatedCount?: number;
    missingSupervisorsCount?: number;
    missingHeadcountCount?: number;
    resourcesFound?: MspXmlResourceSummary[];
    dailyTimephasedBuckets?: Array<{
      dateIso: string;
      dateJalali: string;
      planHrs: number;
      actualHrs: number;
    }>;
    dailyTimephasedByDisc?: Record<string, Record<string, number>>;
    dailyTimephasedByArea?: Record<string, Record<string, number>>;
    minutesPerDay?: number;
  };
}
