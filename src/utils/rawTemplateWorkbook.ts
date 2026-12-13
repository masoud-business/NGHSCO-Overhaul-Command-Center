import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import type {
  ContractorAttendance,
  CoordinationStage,
  DailyDataSheetRow,
  Discipline,
  OverhaulProjectState,
  OverhaulTask,
  PlantArea,
  SupervisorProfile,
} from '../types/overhaul';
import { buildFreshProjectFromMspBaseline } from './baselineBuilder';
import {
  normalizeArea,
  normalizeDiscipline,
  parsePercent,
  parseWorkHours,
} from './mspParser';

function parseNumericCell(raw: unknown): number {
  return parseWorkHours(raw);
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates and downloads a standardized, 6-sheet Persian RTL Raw Master Input Template (.xlsx)
 * so the user can fill in ALL project variables (Project Meta, Supervisors, Contractors/Headcount,
 * MSP Baseline Tasks, Daily Data Sheet, and Coordination Stages) and re-upload it cleanly.
 */
export async function downloadMasterRawInputTemplate(
  state?: OverhaulProjectState
): Promise<string> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'NGHSCO Overhaul Command Center';
  wb.created = new Date();

  const fontPrimary = { name: 'Tahoma', size: 10 };
  const fontHeader = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  const fontInfo = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
  const fillNavy: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  const fillBlueInput: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
  const fillBanner: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  const border: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  const applyHeader = (row: ExcelJS.Row, cols: number) => {
    row.height = 25;
    for (let c = 1; c <= cols; c++) {
      const cell = row.getCell(c);
      cell.font = fontHeader;
      cell.fill = fillNavy;
      cell.border = border;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    }
  };

  // -------------------------------------------------------------------------
  // Sheet 1: 01_مشخصات_پروژه (Project Meta & Executive Leadership)
  // -------------------------------------------------------------------------
  const wsMeta = wb.addWorksheet('01_مشخصات_پروژه', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsMeta.mergeCells('A1:D1');
  wsMeta.getCell('A1').value =
    'فایل خام استاندارد ورود متغیرهای اورهال NGHSCO — سلول‌های آبی را تکمیل کرده و فایل را در تب «پایه‌گذاری، ناظران و فایل خام» بارگذاری کنید.';
  wsMeta.getCell('A1').font = fontInfo;
  wsMeta.getCell('A1').fill = fillBanner;
  wsMeta.getRow(1).height = 28;

  const metaH = wsMeta.getRow(2);
  ['کد متغیر (تغییر ندهید)', 'عنوان فیلد', 'مقدار ورودی (سلول آبی)', 'توضیح / نمونه'].forEach(
    (h, i) => (metaH.getCell(i + 1).value = h)
  );
  applyHeader(metaH, 4);

  const metaRows: Array<[string, string, string | number, string]> = [
    ['projectName', 'نام پروژه اورهال', state?.projectName ?? 'اورهال زمستان ۱۴۰۵ واحد احیای مستقیم (PERED)', 'مثال: اورهال پاییز ۱۴۰۶ واحد احیای مستقیم'],
    ['plantUnit', 'واحد / مجتمع صنعتی', state?.plantUnit ?? 'واحد احیای مستقیم — مجتمع فولاد غدیر نی‌ریز (NGHSCO)', 'نام واحد عملیاتی'],
    ['overhaulCycle', 'دوره تعمیرات اساسی', state?.overhaulCycle ?? 'دوره ۱۸ روزه زمستان ۱۴۰۵', 'توضیح کوتاه دوره'],
    ['startDateJalali', 'تاریخ شروع شمسی (YYYY/MM/DD)', state?.startDateJalali ?? '1405/10/01', 'فرمت: 1405/10/01'],
    ['totalDurationDays', 'مدت کل برنامه‌ای اورهال (روز)', state?.totalDurationDays ?? 18, 'عدد صحیح بین 1 تا 60'],
    ['currentReportDay', 'روز جاری گزارش', state?.currentReportDay ?? 1, 'برای شروع از ابتدا عدد 1 بگذارید'],
    ['overhaulManager', 'مدیر تعمیرات اساسی (Overhaul Manager)', state?.overhaulManager ?? 'مهندس ...', 'نام و سمت مدیر اورهال'],
    ['planningLead', 'رئیس برنامه‌ریزی و کنترل پروژه', state?.planningLead ?? 'مهندس ...', 'مسئول زمان‌بندی و MSP'],
    ['hseLead', 'رئیس ایمنی و HSE اورهال', state?.hseLead ?? 'مهندس ...', 'مسئول صدور PTW و ایمنی'],
    ['executiveSummaryNote', 'یادداشت مدیریتی اولیه (اختیاری)', state?.executiveSummaryNote ?? 'شروع پایش اورهال واحد احیای مستقیم (PERED)', 'در صفحه اول گزارش PDF نمایش داده می‌شود'],
  ];

  metaRows.forEach((mr, idx) => {
    const r = 3 + idx;
    const row = wsMeta.getRow(r);
    row.height = 22;
    mr.forEach((val, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = val;
      cell.font = cIdx === 2 ? { ...fontPrimary, bold: true, color: { argb: 'FF1E3A8A' } } : fontPrimary;
      cell.border = border;
      cell.alignment = { horizontal: cIdx === 0 ? 'center' : 'right', vertical: 'middle', wrapText: true };
      if (cIdx === 2) cell.fill = fillBlueInput;
    });
  });
  wsMeta.columns = [{ width: 24 }, { width: 34 }, { width: 48 }, { width: 38 }];

  // -------------------------------------------------------------------------
  // Sheet 2: 02_ناظران_و_تیم_اجرایی (Executive Supervisors & Field Inspectors)
  // -------------------------------------------------------------------------
  const wsSup = wb.addWorksheet('02_ناظران_و_تیم_اجرایی', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsSup.mergeCells('A1:H1');
  wsSup.getCell('A1').value =
    'لیست ناظران اجرایی، سرپرستان گرایش‌ها، بازرسی فنی و افسران HSE (ردیف‌های جدید را از زیر جدول اضافه کنید)';
  wsSup.getCell('A1').font = fontInfo;
  wsSup.getCell('A1').fill = fillBanner;
  wsSup.getRow(1).height = 25;

  const supH = wsSup.getRow(2);
  ['کد ناظر', 'نام و نام خانوادگی', 'سمت / حوزه مسئولیت', 'گرایش (Discipline)', 'ناحیه (Area)', 'شیفت کاری', 'شماره تماس / داخلی', 'توضیحات اجرایی'].forEach(
    (h, i) => (supH.getCell(i + 1).value = h)
  );
  applyHeader(supH, 8);

  const supSeed = state?.supervisors?.length
    ? state.supervisors
    : [
        {
          id: 'SUP-01',
          code: 'OVR-01',
          fullName: 'مهندس نمونه اول',
          roleTitle: 'ناظر ارشد مکانیک کوره',
          discipline: 'Mechanical' as const,
          area: 'Core' as const,
          shift: 'روزکار' as const,
          phone: '0917-000-0001',
          notes: 'مسئول جبهه کوره احیا',
        },
      ];

  supSeed.forEach((s, idx) => {
    const r = 3 + idx;
    const row = wsSup.getRow(r);
    row.height = 21;
    const vals = [s.code, s.fullName, s.roleTitle, s.discipline, s.area, s.shift, s.phone, s.notes];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = fontPrimary;
      cell.fill = fillBlueInput;
      cell.border = border;
      cell.alignment = { horizontal: cIdx === 0 || cIdx === 3 || cIdx === 4 || cIdx === 5 ? 'center' : 'right', vertical: 'middle' };
    });
    row.getCell(4).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Mechanical,Electrical,Instrumentation,Refractory,Operations,HSE,Planning,Management,Technical,General Services"'],
    };
    row.getCell(5).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Core,MHU,Utility,All"'],
    };
    row.getCell(6).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"روزکار,شیفت A,شیفت B,شیفت C,شیفت D,شب‌کار,مقیم ۲۴ ساعته"'],
    };
  });
  wsSup.columns = [
    { width: 12 },
    { width: 24 },
    { width: 34 },
    { width: 18 },
    { width: 12 },
    { width: 16 },
    { width: 18 },
    { width: 36 },
  ];

  // -------------------------------------------------------------------------
  // Sheet 3: 03_پیمانکاران_و_نفرات (Contractors & Internal Units Headcount)
  // -------------------------------------------------------------------------
  const wsCon = wb.addWorksheet('03_پیمانکاران_و_نفرات', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsCon.mergeCells('A1:G1');
  wsCon.getCell('A1').value =
    'لیست پیمانکاران اجرایی و واحدهای سازمانی NGHSCO همراه با نفرات برنامه‌ای و واقعی روز جاری';
  wsCon.getCell('A1').font = fontInfo;
  wsCon.getCell('A1').fill = fillBanner;
  wsCon.getRow(1).height = 25;

  const conH = wsCon.getRow(2);
  ['کد پیمانکار', 'نام پیمانکار / واحد سازمانی', 'نوع (contractor/internal)', 'گرایش', 'نفرات برنامه‌ای', 'نفرات حاضر واقعی', 'نفر-ساعت ثبت‌شده روز'].forEach(
    (h, i) => (conH.getCell(i + 1).value = h)
  );
  applyHeader(conH, 7);

  const activeManEntries =
    state?.manpowerLogs[state.manpowerLogs.length - 1]?.entries ?? [];
  activeManEntries.forEach((e, idx) => {
    const r = 3 + idx;
    const row = wsCon.getRow(r);
    row.height = 21;
    const vals = [
      e.contractorId,
      e.name,
      e.type,
      e.discipline,
      e.plannedHeadcount,
      e.actualHeadcount,
      e.loggedManHours,
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = fontPrimary;
      cell.fill = fillBlueInput;
      cell.border = border;
      cell.alignment = { horizontal: cIdx === 1 ? 'right' : 'center', vertical: 'middle' };
      if (cIdx >= 4) cell.numFmt = '#,##0';
    });
    row.getCell(3).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"contractor,internal"'],
    };
    row.getCell(4).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"Mechanical,Electrical,Instrumentation,Refractory,General"'],
    };
  });
  wsCon.columns = [
    { width: 14 },
    { width: 38 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
  ];

  // -------------------------------------------------------------------------
  // Sheet 4: 04_فعالیتهای_MSP_Baseline (Baseline WBS Tasks)
  // -------------------------------------------------------------------------
  const wsTasks = wb.addWorksheet('04_فعالیتهای_MSP_Baseline', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsTasks.mergeCells('A1:L1');
  wsTasks.getCell('A1').value =
    'جدول فعالیت‌های برنامه مبنا (MSP Baseline) — اگر این شیت را پر کنید، کل برنامه مبنا و منحنی S از نو ساخته می‌شود';
  wsTasks.getCell('A1').font = fontInfo;
  wsTasks.getCell('A1').fill = fillBanner;
  wsTasks.getRow(1).height = 25;

  const taskH = wsTasks.getRow(2);
  [
    'WBS',
    'Task Name',
    'Discipline',
    'Area',
    'Baseline Work (hrs)',
    'Actual Work (hrs)',
    'Actual % Complete',
    'Start Day',
    'Finish Day',
    'Critical (Yes/No)',
    'Responsible',
    'Resource Names',
  ].forEach((h, i) => (taskH.getCell(i + 1).value = h));
  applyHeader(taskH, 12);

  (state?.tasks ?? []).forEach((t, idx) => {
    const r = 3 + idx;
    const row = wsTasks.getRow(r);
    row.height = 21;
    const vals = [
      t.wbs,
      t.taskName,
      t.discipline,
      t.area,
      t.baselineWork,
      t.actualWork,
      t.percentComplete,
      t.startDay,
      t.finishDay,
      t.critical ? 'Yes' : 'No',
      t.responsible,
      t.resourceNames,
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = fontPrimary;
      cell.fill = fillBlueInput;
      cell.border = border;
      cell.alignment = { horizontal: cIdx === 1 || cIdx === 10 || cIdx === 11 ? 'right' : 'center', vertical: 'middle' };
    });
    row.getCell(3).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"Mechanical,Electrical,Instrumentation,Refractory"'],
    };
    row.getCell(4).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"Core,MHU,Utility"'],
    };
    row.getCell(10).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"Yes,No"'],
    };
  });
  wsTasks.columns = [
    { width: 10 },
    { width: 44 },
    { width: 16 },
    { width: 12 },
    { width: 16 },
    { width: 15 },
    { width: 15 },
    { width: 11 },
    { width: 11 },
    { width: 14 },
    { width: 24 },
    { width: 28 },
  ];

  // -------------------------------------------------------------------------
  // Sheet 5: 05_شیت_Data_روزانه (Optional Daily Data Sheet Override)
  // -------------------------------------------------------------------------
  const wsDs = wb.addWorksheet('05_شیت_Data_روزانه', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsDs.mergeCells('A1:L1');
  wsDs.getCell('A1').value =
    'اختیاری: ورود مستقیم نفر-ساعت‌های روزانه شیت Data (در صورت خالی گذاشتن، به‌صورت خودکار از شیت MSP Baseline محاسبه می‌شود)';
  wsDs.getCell('A1').font = fontInfo;
  wsDs.getCell('A1').fill = fillBanner;
  wsDs.getRow(1).height = 25;

  const dsH = wsDs.getRow(2);
  [
    'Day',
    'Date',
    'Overhaul Plan Hrs',
    'Overhaul Actual Hrs',
    'Overhaul Plan %',
    'Overhaul Actual %',
    'Mech Actual Hrs',
    'Elec Actual Hrs',
    'Inst Actual Hrs',
    'Refr Actual Hrs',
    'Min Temp',
    'Weather',
  ].forEach((h, i) => (dsH.getCell(i + 1).value = h));
  applyHeader(dsH, 12);

  (state?.dataSheetRows ?? []).forEach((dr, idx) => {
    const r = 3 + idx;
    const row = wsDs.getRow(r);
    row.height = 20;
    const vals = [
      dr.day,
      dr.dateJalali,
      dr.overhaulPlanHrs,
      dr.overhaulActualHrs,
      dr.overhaulPlanPct,
      dr.overhaulActualPct,
      dr.mechanicalActualHrs,
      dr.electricalActualHrs,
      dr.instrumentationActualHrs,
      dr.refractoryActualHrs,
      dr.minTemp,
      dr.weather,
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = fontPrimary;
      cell.fill = fillBlueInput;
      cell.border = border;
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
  });
  wsDs.columns = Array(12).fill({ width: 15 });

  // -------------------------------------------------------------------------
  // Sheet 6: 06_مراحل_هماهنگی_PERED (Coordination Flowchart Stages)
  // -------------------------------------------------------------------------
  const wsCoord = wb.addWorksheet('06_مراحل_هماهنگی_PERED', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsCoord.mergeCells('A1:H1');
  wsCoord.getCell('A1').value =
    'گیت‌های تحویل بین‌واحدی و آمادگی مکانیکال (MC) و مجوزهای PTW (توقف، تحویل، تعمیرات، تست سرد و راه‌اندازی)';
  wsCoord.getCell('A1').font = fontInfo;
  wsCoord.getCell('A1').fill = fillBanner;
  wsCoord.getRow(1).height = 25;

  const coordH = wsCoord.getRow(2);
  ['ترتیب', 'عنوان کوتاه', 'عنوان کامل مرحله', 'گرایش مسئول', 'ناحیه', 'پیشرفت (%)', 'تعداد PTW فعال', 'هماهنگ‌کننده / مسئول'].forEach(
    (h, i) => (coordH.getCell(i + 1).value = h)
  );
  applyHeader(coordH, 8);

  (state?.coordinationStages ?? []).forEach((st, idx) => {
    const r = 3 + idx;
    const row = wsCoord.getRow(r);
    row.height = 21;
    const vals = [
      st.order,
      st.shortTitle,
      st.title,
      st.leadDiscipline,
      st.area,
      st.progressPct,
      st.activePermits,
      st.coordinator,
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = fontPrimary;
      cell.fill = fillBlueInput;
      cell.border = border;
      cell.alignment = { horizontal: cIdx === 1 || cIdx === 2 || cIdx === 7 ? 'right' : 'center', vertical: 'middle' };
    });
  });
  wsCoord.columns = [
    { width: 9 },
    { width: 22 },
    { width: 38 },
    { width: 16 },
    { width: 12 },
    { width: 13 },
    { width: 14 },
    { width: 24 },
  ];

  const buffer = await wb.xlsx.writeBuffer();
  const fileName = 'NGHSCO_Overhaul_Master_Input_Template.xlsx';
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, fileName);
  return fileName;
}

export interface MasterTemplateImportResult {
  nextState: OverhaulProjectState;
  summary: {
    metaFieldsUpdated: number;
    supervisorsCount: number;
    contractorsCount: number;
    tasksCount: number;
    coordinationCount: number;
  };
}

const VALID_SUPERVISOR_DISCIPLINES: SupervisorProfile['discipline'][] = [
  'Mechanical',
  'Electrical',
  'Instrumentation',
  'Refractory',
  'Operations',
  'HSE',
  'Planning',
  'Management',
  'Technical',
  'General Services',
];

const VALID_SUPERVISOR_SHIFTS: SupervisorProfile['shift'][] = [
  'روزکار',
  'شیفت A',
  'شیفت B',
  'شیفت C',
  'شیفت D',
  'شب‌کار',
  'مقیم ۲۴ ساعته',
];

function inferSupervisorShift(rawShift: string, roleTitle: string): SupervisorProfile['shift'] {
  const trimmed = rawShift.trim();
  if (VALID_SUPERVISOR_SHIFTS.includes(trimmed as SupervisorProfile['shift'])) {
    return trimmed as SupervisorProfile['shift'];
  }
  if (/شیفت\s*A|سرشیفت\s*A/i.test(roleTitle)) return 'شیفت A';
  if (/شیفت\s*B|سرشیفت\s*B/i.test(roleTitle)) return 'شیفت B';
  if (/شیفت\s*C|سرشیفت\s*C/i.test(roleTitle)) return 'شیفت C';
  if (/شیفت\s*D|سرشیفت\s*D/i.test(roleTitle)) return 'شیفت D';
  return 'روزکار';
}

const META_KEYS = new Set([
  'projectName',
  'plantUnit',
  'overhaulCycle',
  'chartStartDateJalali',
  'startDateJalali',
  'totalDurationDays',
  'currentReportDay',
  'overhaulManager',
  'planningLead',
  'hseLead',
  'executiveSummaryNote',
]);

/**
 * Parses a filled NGHSCO_Overhaul_Master_Input_Template (.xlsx or stacked .csv)
 * from raw binary/string buffer and merges all populated sections into OverhaulProjectState.
 */
export function parseMasterRawInputWorkbookBuffer(
  rawInput: ArrayBuffer | Uint8Array | string,
  fileName: string,
  currentState: OverhaulProjectState,
  zeroOutActuals = false
): MasterTemplateImportResult {
  const isCsv = fileName.toLowerCase().endsWith('.csv');
  let wb: XLSX.WorkBook;
  if (typeof rawInput === 'string') {
    wb = XLSX.read(rawInput, { type: 'string', raw: true });
  } else if (isCsv) {
    const bytes = rawInput instanceof Uint8Array ? rawInput : new Uint8Array(rawInput);
    const utf8Text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    const hasGarbled = utf8Text.includes('\uFFFD');
    const decodedText = hasGarbled
      ? new TextDecoder('windows-1256', { fatal: false }).decode(bytes)
      : utf8Text;
    wb = XLSX.read(decodedText, { type: 'string', raw: true });
  } else {
    wb = XLSX.read(rawInput, { type: 'array' });
  }

  let nextState: OverhaulProjectState = { ...currentState };
  let metaFieldsUpdated = 0;
  let supervisorsCount = 0;
  let contractorsCount = 0;
  let tasksCount = 0;
  let coordinationCount = 0;

  let metaRowsAoa: unknown[][] | null = null;
  let supRowsAoa: unknown[][] | null = null;
  let conRowsAoa: unknown[][] | null = null;
  let taskRowsAoa: unknown[][] | null = null;
  let dsRowsAoa: unknown[][] | null = null;
  let coordRowsAoa: unknown[][] | null = null;

  const metaSheetName = wb.SheetNames.find((n) => n.includes('مشخصات') || n.startsWith('01_'));
  const supSheetName = wb.SheetNames.find((n) => n.includes('ناظر') || n.startsWith('02_'));
  const conSheetName = wb.SheetNames.find((n) => n.includes('پیمانکار') || n.startsWith('03_'));
  const taskSheetName = wb.SheetNames.find(
    (n) => n.includes('Baseline') || n.includes('فعالیت') || n.startsWith('04_')
  );
  const dsSheetName = wb.SheetNames.find((n) => n.includes('Data') || n.startsWith('05_'));
  const coordSheetName = wb.SheetNames.find((n) => n.includes('هماهنگی') || n.startsWith('06_'));

  const isMultiSheetTemplate = Boolean(
    metaSheetName || supSheetName || conSheetName || taskSheetName || dsSheetName || coordSheetName
  );

  if (isMultiSheetTemplate) {
    if (metaSheetName) metaRowsAoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[metaSheetName], { header: 1 }).slice(2);
    if (supSheetName) supRowsAoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[supSheetName], { header: 1 }).slice(2);
    if (conSheetName) conRowsAoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[conSheetName], { header: 1 }).slice(2);
    if (taskSheetName) taskRowsAoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[taskSheetName], { header: 1 }).slice(2);
    if (dsSheetName) dsRowsAoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[dsSheetName], { header: 1 }).slice(1);
    if (coordSheetName) coordRowsAoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[coordSheetName], { header: 1 }).slice(2);
  } else if (wb.SheetNames.length > 0) {
    // Stacked single-sheet CSV/workbook parser
    const allRows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], {
      header: 1,
      defval: '',
    });

    const collectedMeta: unknown[][] = [];
    const collectedSups: unknown[][] = [];
    const collectedCons: unknown[][] = [];
    const collectedTasks: unknown[][] = [];
    const collectedDs: unknown[][] = [];
    const collectedCoords: unknown[][] = [];

    let section: 'none' | 'sup' | 'con' | 'task' | 'ds' | 'coord' = 'none';

    for (const r of allRows) {
      const c0 = String(r[0] ?? '').trim();
      const c1 = String(r[1] ?? '').trim();
      const nonEmpty = r.some((cell) => String(cell ?? '').trim() !== '');

      if (!nonEmpty) {
        if (section === 'task' || section === 'ds' || section === 'coord') {
          section = 'none';
        }
        continue;
      }

      if (META_KEYS.has(c0)) {
        collectedMeta.push(r);
        continue;
      }
      if (c0 === 'کد ناظر' && c1.includes('نام')) {
        section = 'sup';
        continue;
      }
      if (c0 === 'کد پیمانکار' && c1.includes('نام')) {
        section = 'con';
        continue;
      }
      if (c0.toUpperCase() === 'WBS' && c1.toLowerCase().includes('task')) {
        section = 'task';
        continue;
      }
      if (c0.toLowerCase() === 'day' && c1.toLowerCase() === 'date') {
        section = 'ds';
        collectedDs.push(r); // preserve header row at index 0
        continue;
      }
      if (c0 === 'ترتیب' && c1.includes('عنوان')) {
        section = 'coord';
        continue;
      }

      if (/^OVR-\d+$/i.test(c0) && c1) {
        collectedSups.push(r);
        continue;
      }
      if (/^XML-R\d+$/i.test(c0) && c1) {
        collectedCons.push(r);
        continue;
      }

      if (section === 'sup' && c1 && !c0.startsWith('لیست ') && !c0.startsWith('فایل ')) {
        collectedSups.push(r);
      } else if (section === 'con' && c1 && !c0.startsWith('لیست ') && !c0.startsWith('جدول ')) {
        collectedCons.push(r);
      } else if (section === 'task' && c1 && !c0.startsWith('اختیاری')) {
        collectedTasks.push(r);
      } else if (section === 'ds' && /^\d+$/.test(c0)) {
        collectedDs.push(r);
      } else if (section === 'coord' && c1 && /^\d+$/.test(c0)) {
        collectedCoords.push(r);
      }
    }

    if (collectedMeta.length > 0) metaRowsAoa = collectedMeta;
    if (collectedSups.length > 0) supRowsAoa = collectedSups;
    if (collectedCons.length > 0) conRowsAoa = collectedCons;
    if (collectedTasks.length > 0) taskRowsAoa = collectedTasks;
    if (collectedDs.length > 1) dsRowsAoa = collectedDs;
    if (collectedCoords.length > 0) coordRowsAoa = collectedCoords;
  }

  // 1. Project Meta Section
  if (metaRowsAoa) {
    const metaMap = new Map<string, string>();
    metaRowsAoa.forEach((r) => {
      const key = String(r[0] ?? '').trim();
      const val = String(r[2] ?? '').trim();
      if (key && val) metaMap.set(key, val);
    });
    const setStr = (k: string, cur: string) => {
      const v = metaMap.get(k);
      if (v) {
        metaFieldsUpdated++;
        return v;
      }
      return cur;
    };
    nextState.projectName = setStr('projectName', nextState.projectName);
    nextState.plantUnit = setStr('plantUnit', nextState.plantUnit);
    nextState.overhaulCycle = setStr('overhaulCycle', nextState.overhaulCycle);
    nextState.chartStartDateJalali = setStr(
      'chartStartDateJalali',
      nextState.chartStartDateJalali || nextState.startDateJalali
    );
    nextState.startDateJalali = setStr('startDateJalali', nextState.startDateJalali);
    nextState.overhaulManager = setStr('overhaulManager', nextState.overhaulManager);
    nextState.planningLead = setStr('planningLead', nextState.planningLead);
    nextState.hseLead = setStr('hseLead', nextState.hseLead);
    const safeVal = (v: string) => (v.includes('???') ? '' : v);
    const note = safeVal(metaMap.get('executiveSummaryNote') ?? '');
    if (note) {
      nextState.executiveSummaryNote = note;
      metaFieldsUpdated++;
    }

    if (metaMap.has('totalDurationDays')) {
      const d = Math.max(1, Math.min(60, Math.round(parseNumericCell(metaMap.get('totalDurationDays')))));
      if (d > 0) {
        nextState.totalDurationDays = d;
        metaFieldsUpdated++;
      }
    }
    if (metaMap.has('currentReportDay')) {
      const curD = Math.max(
        1,
        Math.min(nextState.totalDurationDays, Math.round(parseNumericCell(metaMap.get('currentReportDay'))))
      );
      if (curD > 0) {
        nextState.currentReportDay = curD;
        metaFieldsUpdated++;
      }
    }
  }

  // 2. Supervisors Section
  if (supRowsAoa) {
    const parsedSups: SupervisorProfile[] = [];
    supRowsAoa.forEach((r, idx) => {
      const fullName = String(r[1] ?? '').trim();
      if (!fullName) return;
      const roleTitle = String(r[2] ?? 'ناظر اجرایی').trim();
      const rawDisc = String(r[3] ?? 'Mechanical').trim();
      const discipline = (
        VALID_SUPERVISOR_DISCIPLINES.includes(rawDisc as SupervisorProfile['discipline'])
          ? rawDisc
          : normalizeDiscipline(rawDisc)
      ) as SupervisorProfile['discipline'];
      const rawArea = String(r[4] ?? 'All').trim();
      const area = (['Core', 'MHU', 'Utility', 'All'].includes(rawArea) ? rawArea : 'All') as SupervisorProfile['area'];
      const shift = inferSupervisorShift(String(r[5] ?? ''), roleTitle);
      parsedSups.push({
        id: `SUP-IMP-${idx + 1}`,
        code: String(r[0] ?? `OVR-${String(idx + 1).padStart(2, '0')}`).trim(),
        fullName,
        roleTitle,
        discipline,
        area,
        shift,
        phone: String(r[6] ?? '—').trim() || '—',
        notes: String(r[7] ?? '').trim(),
      });
    });
    if (parsedSups.length > 0) {
      nextState.supervisors = parsedSups;
      supervisorsCount = parsedSups.length;
    }
  }

  // 3. Contractors Section
  let parsedContractors: ContractorAttendance[] = [];
  if (conRowsAoa) {
    conRowsAoa.forEach((r, idx) => {
      const name = String(r[1] ?? '').trim();
      if (!name) return;
      const rawType = String(r[2] ?? 'contractor').toLowerCase();
      const type: 'contractor' | 'internal' =
        rawType.includes('internal') || rawType.includes('سازمان') ? 'internal' : 'contractor';
      const rawDisc = String(r[3] ?? 'General').trim();
      const discipline: Discipline | 'General' =
        rawDisc === 'General' || rawDisc === 'عمومی'
          ? 'General'
          : normalizeDiscipline(rawDisc || name);
      const plannedHeadcount = Math.max(0, Math.round(parseNumericCell(r[4])));
      const actualHeadcount = Math.max(0, Math.round(parseNumericCell(r[5])));
      const loggedManHours = Math.max(0, Math.round(parseNumericCell(r[6])));
      parsedContractors.push({
        contractorId: String(r[0] ?? `C-${idx + 1}`).trim(),
        name,
        type,
        discipline,
        plannedHeadcount,
        actualHeadcount: zeroOutActuals ? 0 : actualHeadcount,
        loggedManHours: zeroOutActuals ? 0 : loggedManHours,
      });
    });
    if (parsedContractors.length > 0) {
      contractorsCount = parsedContractors.length;
      nextState.manpowerLogs = nextState.manpowerLogs.map((log, i, arr) => ({
        ...log,
        entries: parsedContractors.map((c) => ({
          ...c,
          actualHeadcount: i === arr.length - 1 ? c.actualHeadcount : Math.round(c.plannedHeadcount * 0.9),
          loggedManHours: i === arr.length - 1 ? c.loggedManHours : Math.round(c.plannedHeadcount * 7.2),
        })),
      }));
    }
  }

  // 4. MSP Baseline Tasks Section -> rebuild entire baseline S-Curve cleanly!
  if (taskRowsAoa) {
    const importedTasks: OverhaulTask[] = [];
    taskRowsAoa.forEach((r, idx) => {
      const taskName = String(r[1] ?? '').trim();
      if (!taskName) return;
      const discipline = normalizeDiscipline(r[2] || taskName);
      const area = normalizeArea(r[3] || taskName) as PlantArea;
      const baselineWork = Math.max(0, Math.round(parseNumericCell(r[4])));
      const actualWork = Math.max(0, Math.round(parseNumericCell(r[5])));
      const percentComplete = parsePercent(r[6]);
      const startDay = Math.max(1, Math.round(parseNumericCell(r[7]) || 1));
      const finishDay = Math.max(
        startDay,
        Math.round(parseNumericCell(r[8]) || Math.min(nextState.totalDurationDays, startDay + 5))
      );
      const critStr = String(r[9] ?? '').toLowerCase();
      const critical = critStr === 'yes' || critStr === 'true' || critStr === '1' || critStr === 'بله';

      importedTasks.push({
        id: `TPL-${idx + 1}`,
        wbs: String(r[0] ?? `${idx + 1}`).trim(),
        taskName,
        discipline,
        area,
        baselineWork,
        actualWork,
        percentComplete,
        plannedPercentAtDay10: 50,
        startDay,
        finishDay,
        startDateStr: '',
        finishDateStr: '',
        critical,
        status: 'on_track',
        responsible: String(r[10] ?? 'واحد اجرایی').trim(),
        resourceNames: String(r[11] ?? '—').trim(),
        delayReason: '—',
        correctiveAction: 'بر اساس فایل ورودی استاندارد',
        isManualOverride: false,
        overriddenFields: [],
      });
    });

    if (importedTasks.length > 0) {
      tasksCount = importedTasks.length;
      nextState = buildFreshProjectFromMspBaseline(importedTasks, nextState, {
        projectName: nextState.projectName,
        plantUnit: nextState.plantUnit,
        overhaulCycle: nextState.overhaulCycle,
        chartStartDateJalali: nextState.chartStartDateJalali || nextState.startDateJalali,
        startDateJalali: nextState.startDateJalali,
        totalDurationDays: nextState.totalDurationDays,
        currentReportDay: nextState.currentReportDay,
        fileName,
        zeroOutActuals,
        keepSupervisors: true,
        keepContractors: parsedContractors.length > 0,
      });
    }
  }

  // 5. Optional Daily Data Sheet partial override
  if (dsRowsAoa && dsRowsAoa.length > 1 && !zeroOutActuals) {
    const headerRow = dsRowsAoa[0].map((h) => String(h ?? '').trim().toLowerCase());
    const colIndex = (candidates: string[], fallbackIdx: number) => {
      const found = headerRow.findIndex((h) => candidates.some((c) => h.includes(c)));
      return found >= 0 ? found : fallbackIdx;
    };

    const idxDay = colIndex(['day'], 0);
    const idxDate = colIndex(['date'], 1);
    const idxPlanHrs = colIndex(['overhaul plan hrs'], 2);
    const idxActHrs = colIndex(['overhaul actual hrs'], 3);
    const idxPlanPct = colIndex(['overhaul plan %'], 4);
    const idxActPct = colIndex(['overhaul actual %'], 5);
    const idxMechAct = colIndex(['mechanical (actual)', 'mech actual'], 6);
    const idxElecAct = colIndex(['electrial (actual)', 'electrical (actual)', 'elec actual'], 7);
    const idxInstAct = colIndex(['instrumentation (actual)', 'inst actual'], 8);
    const idxRefrAct = colIndex(['refractory (actual)', 'refr actual'], 9);
    const idxMinTemp = colIndex(['min temp'], 10);
    const idxWeather = colIndex(['weather'], 11);

    const parsedOverrides = new Map<number, Partial<DailyDataSheetRow>>();
    dsRowsAoa.slice(1).forEach((r) => {
      const day = Math.round(parseNumericCell(r[idxDay]));
      if (day < 1) return;
      const optNum = (v: unknown) =>
        v === null || v === undefined || String(v).trim() === '' ? null : parseNumericCell(v);
      parsedOverrides.set(day, {
        dateJalali: String(r[idxDate] ?? '').trim() || undefined,
        overhaulPlanHrs: optNum(r[idxPlanHrs]) ?? undefined,
        overhaulActualHrs: optNum(r[idxActHrs]),
        overhaulPlanPct: optNum(r[idxPlanPct]) ?? undefined,
        overhaulActualPct: optNum(r[idxActPct]),
        mechanicalActualHrs: optNum(r[idxMechAct]),
        electricalActualHrs: optNum(r[idxElecAct]),
        instrumentationActualHrs: optNum(r[idxInstAct]),
        refractoryActualHrs: optNum(r[idxRefrAct]),
        minTemp: optNum(r[idxMinTemp]),
        weather: String(r[idxWeather] ?? '').trim() || undefined,
      });
    });

    if (parsedOverrides.size > 0) {
      nextState.dataSheetRows = nextState.dataSheetRows.map((row) => {
        const ov = parsedOverrides.get(row.day);
        if (!ov) return row;
        return {
          ...row,
          dateJalali: ov.dateJalali ?? row.dateJalali,
          overhaulPlanHrs: ov.overhaulPlanHrs ?? row.overhaulPlanHrs,
          overhaulActualHrs: ov.overhaulActualHrs !== undefined ? ov.overhaulActualHrs : row.overhaulActualHrs,
          overhaulPlanPct: ov.overhaulPlanPct ?? row.overhaulPlanPct,
          overhaulActualPct: ov.overhaulActualPct !== undefined ? ov.overhaulActualPct : row.overhaulActualPct,
          mechanicalActualHrs: ov.mechanicalActualHrs !== undefined ? ov.mechanicalActualHrs : row.mechanicalActualHrs,
          electricalActualHrs: ov.electricalActualHrs !== undefined ? ov.electricalActualHrs : row.electricalActualHrs,
          instrumentationActualHrs:
            ov.instrumentationActualHrs !== undefined
              ? ov.instrumentationActualHrs
              : row.instrumentationActualHrs,
          refractoryActualHrs: ov.refractoryActualHrs !== undefined ? ov.refractoryActualHrs : row.refractoryActualHrs,
          minTemp: ov.minTemp !== undefined ? ov.minTemp : row.minTemp,
          weather: ov.weather ?? row.weather,
        };
      });
    }
  }

  // 6. Coordination Stages Section
  if (coordRowsAoa) {
    const parsedStages: CoordinationStage[] = [];
    coordRowsAoa.forEach((r, idx) => {
      const shortTitle = String(r[1] ?? '').trim();
      if (!shortTitle) return;
      const pct = Math.max(0, Math.min(100, Math.round(parseNumericCell(r[5]))));
      const rawLead = String(r[3] ?? 'Operations').trim();
      const validLeads = ['Mechanical', 'Electrical', 'Instrumentation', 'Refractory', 'Operations', 'HSE'];
      const leadDiscipline = (validLeads.includes(rawLead) ? rawLead : 'Operations') as CoordinationStage['leadDiscipline'];
      const rawArea = String(r[4] ?? 'All').trim();
      const area = (['Core', 'MHU', 'Utility', 'All'].includes(rawArea) ? rawArea : 'All') as CoordinationStage['area'];
      parsedStages.push({
        id: `STG-IMP-${idx + 1}`,
        order: Math.round(parseNumericCell(r[0]) || idx + 1),
        shortTitle,
        title: String(r[2] ?? shortTitle).trim(),
        leadDiscipline,
        area,
        progressPct: zeroOutActuals ? (idx === 0 ? 10 : 0) : pct,
        status: zeroOutActuals
          ? idx === 0
            ? 'active'
            : 'pending'
          : pct >= 100
          ? 'completed'
          : pct > 0
          ? 'active'
          : 'pending',
        activePermits: zeroOutActuals ? 0 : Math.max(0, Math.round(parseNumericCell(r[6]))),
        handoffFrom: idx === 0 ? 'تولید' : parsedStages[idx - 1]?.shortTitle ?? 'مرحله قبل',
        handoffTo: 'مرحله بعد',
        coordinator: String(r[7] ?? 'ستاد هماهنگی').trim(),
        blockerNote: 'واردشده از فایل خام استاندارد',
      });
    });
    if (parsedStages.length > 0) {
      nextState.coordinationStages = parsedStages;
      coordinationCount = parsedStages.length;
    }
  }

  return {
    nextState,
    summary: {
      metaFieldsUpdated,
      supervisorsCount,
      contractorsCount,
      tasksCount,
      coordinationCount,
    },
  };
}

export async function importMasterRawInputWorkbook(
  file: File,
  currentState: OverhaulProjectState,
  zeroOutActuals = false
): Promise<MasterTemplateImportResult> {
  const buf = await file.arrayBuffer();
  return parseMasterRawInputWorkbookBuffer(buf, file.name, currentState, zeroOutActuals);
}
