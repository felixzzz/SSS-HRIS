'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  MapPin,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import { formatDateID, formatTimeID } from '@/lib/format';
import { getJakartaDateString } from '@/lib/geofence';
import { getJakartaDayOfWeek } from '@/lib/shift';

type CellKind =
  | 'ON_TIME'
  | 'LATE'
  | 'WFA'
  | 'LEAVE'
  | 'HOLIDAY'
  | 'OFF'
  | 'ABSENT'
  | 'FUTURE';

interface ReportDayCell {
  date: string;
  kind: CellKind;
  logId: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  lateMinutes: number;
  workDurationMinutes: number;
  locationName: string | null;
  distanceMeters: number | null;
  notes: string | null;
  shiftName: string | null;
  shiftTime: string | null;
  leaveType: 'ANNUAL' | 'SICK' | 'PERMIT' | null;
  leaveReason: string | null;
  holidayName: string | null;
}

interface ReportEmployeeSummary {
  presentDays: number;
  onTimeDays: number;
  lateDays: number;
  wfaDays: number;
  leaveDays: number;
  absentDays: number;
  totalLateMinutes: number;
  totalWorkMinutes: number;
}

interface ReportRow {
  employee: {
    id: string;
    nik: string;
    fullName: string;
    position: string;
    employmentStatus: string;
    department: { id: string; name: string; code: string };
  };
  summary: ReportEmployeeSummary;
  days: ReportDayCell[];
}

interface ReportResponse {
  month: string;
  today: string;
  dates: string[];
  holidays: { date: string; name: string }[];
  rows: ReportRow[];
}

interface DepartmentOption {
  id: string;
  name: string;
  code: string;
}

interface AttendanceDetail {
  id: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkInLat: number;
  checkInLng: number;
  checkInDistanceMeters: number | null;
  checkInAccuracyMeters: number | null;
  checkInSelfie: string;
  checkOutSelfie: string | null;
  notes: string | null;
  checkInLocation: { name: string } | null;
}

interface DayStaffEntry {
  employee: ReportRow['employee'];
  cell: ReportDayCell;
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const LEAVE_LABEL: Record<string, string> = {
  ANNUAL: 'Cuti',
  SICK: 'Sakit',
  PERMIT: 'Izin',
};

const KIND_META: Record<
  CellKind,
  { label: string; cellClass: string; badgeClass: string; dotClass: string }
> = {
  ON_TIME: {
    label: 'Tepat Waktu',
    cellClass: 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100',
    badgeClass: 'bg-emerald-100 text-emerald-800',
    dotClass: 'bg-emerald-500',
  },
  LATE: {
    label: 'Terlambat',
    cellClass: 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100',
    badgeClass: 'bg-amber-200 text-amber-900',
    dotClass: 'bg-amber-500',
  },
  WFA: {
    label: 'WFA',
    cellClass: 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100',
    badgeClass: 'bg-sky-100 text-sky-800',
    dotClass: 'bg-sky-500',
  },
  LEAVE: {
    label: 'Cuti / Izin / Sakit',
    cellClass: 'bg-indigo-50 border-indigo-200 text-indigo-900 hover:bg-indigo-100',
    badgeClass: 'bg-indigo-100 text-indigo-800',
    dotClass: 'bg-indigo-500',
  },
  HOLIDAY: {
    label: 'Libur Nasional',
    cellClass: 'bg-rose-50/70 border-rose-200 text-rose-800 hover:bg-rose-100/70',
    badgeClass: 'bg-rose-100 text-rose-800',
    dotClass: 'bg-rose-500',
  },
  OFF: {
    label: 'Akhir Pekan / OFF',
    cellClass: 'bg-slate-50 border-slate-200 text-slate-400',
    badgeClass: 'bg-slate-100 text-slate-600',
    dotClass: 'bg-slate-300',
  },
  ABSENT: {
    label: 'Alpha',
    cellClass: 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100',
    badgeClass: 'bg-rose-100 text-rose-800',
    dotClass: 'bg-rose-500',
  },
  FUTURE: {
    label: 'Belum Ada Log',
    cellClass: 'bg-white border-slate-200 text-slate-400',
    badgeClass: 'bg-slate-100 text-slate-500',
    dotClass: 'bg-slate-200',
  },
};

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  return `${MONTH_NAMES[(m ?? 1) - 1] ?? ''} ${y}`;
}

function formatDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return '-';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}j ${m}m` : `${m}m`;
}

export function MonthlyReportClient() {
  const [month, setMonth] = useState<string>(() =>
    getJakartaDateString(new Date()).slice(0, 7)
  );
  const [departmentId, setDepartmentId] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [viewMode, setViewMode] = useState<'monthly' | 'employee'>('monthly');
  const [selectedEmpId, setSelectedEmpId] = useState<string>('');

  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  // Detail modal
  const [selectedCell, setSelectedCell] = useState<{
    employee: ReportRow['employee'];
    cell: ReportDayCell;
  } | null>(null);
  const [detail, setDetail] = useState<AttendanceDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    fetch('/api/departments')
      .then((res) => (res.ok ? res.json() : null))
      .then((j) => {
        if (active && j?.ok) setDepartments(j.data ?? []);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ month });
    if (departmentId) params.set('departmentId', departmentId);
    if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());

    fetch(`/api/reports/monthly?${params.toString()}`)
      .then(async (res) => ({ ok: res.ok, json: await res.json() }))
      .then(({ ok, json }) => {
        if (!active) return;
        if (ok && json.ok) {
          const data: ReportResponse = json.data;
          setReport(data);
          setError('');
          if (data.rows.length > 0) {
            setSelectedEmpId((prev) =>
              data.rows.some((r) => r.employee.id === prev)
                ? prev
                : data.rows[0].employee.id
            );
          } else {
            setSelectedEmpId('');
          }
        } else {
          setError(json.error ?? 'Gagal memuat laporan absensi bulanan');
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError('Gagal menghubungi server');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [month, departmentId, debouncedSearch]);

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of report?.holidays ?? []) {
      map.set(h.date, h.name);
    }
    return map;
  }, [report]);

  // Group ONLY attended staff (logId !== null) by date for the Monthly Calendar view
  const attendedByDate = useMemo(() => {
    const map = new Map<string, DayStaffEntry[]>();
    if (!report) return map;
    for (const row of report.rows) {
      for (const cell of row.days) {
        if (cell.logId && cell.kind !== 'ABSENT') {
          const list = map.get(cell.date) ?? [];
          list.push({ employee: row.employee, cell });
          map.set(cell.date, list);
        }
      }
    }
    // Sort by check-in time ascending within each day
    for (const [, list] of map) {
      list.sort((a, b) =>
        (a.cell.checkInTime ?? '').localeCompare(b.cell.checkInTime ?? '')
      );
    }
    return map;
  }, [report]);

  const monthCalendarWeeks = useMemo(() => {
    if (!report || report.dates.length === 0) return [];
    const firstDate = report.dates[0];
    const firstDow = getJakartaDayOfWeek(new Date(`${firstDate}T12:00:00+07:00`)); // 1=Mon..7=Sun
    const leadingBlanks = firstDow - 1;
    const slots: (string | null)[] = [];
    for (let i = 0; i < leadingBlanks; i++) slots.push(null);
    for (const d of report.dates) slots.push(d);
    while (slots.length % 7 !== 0) slots.push(null);

    const weeks: (string | null)[][] = [];
    for (let i = 0; i < slots.length; i += 7) {
      weeks.push(slots.slice(i, i + 7));
    }
    return weeks;
  }, [report]);

  const activeEmployeeRow = useMemo(() => {
    if (!report || report.rows.length === 0) return null;
    return (
      report.rows.find((r) => r.employee.id === selectedEmpId) ?? report.rows[0]
    );
  }, [report, selectedEmpId]);

  const employeeCalendarWeeks = useMemo(() => {
    if (!report || !activeEmployeeRow || report.dates.length === 0) return [];
    const firstDate = report.dates[0];
    const firstDow = getJakartaDayOfWeek(new Date(`${firstDate}T12:00:00+07:00`));
    const leadingBlanks = firstDow - 1;
    const slots: (ReportDayCell | null)[] = [];
    for (let i = 0; i < leadingBlanks; i++) slots.push(null);
    for (const d of activeEmployeeRow.days) slots.push(d);
    while (slots.length % 7 !== 0) slots.push(null);

    const weeks: (ReportDayCell | null)[][] = [];
    for (let i = 0; i < slots.length; i += 7) {
      weeks.push(slots.slice(i, i + 7));
    }
    return weeks;
  }, [report, activeEmployeeRow]);

  const exportCsvUrl = useMemo(() => {
    const params = new URLSearchParams({ month, format: 'csv' });
    if (departmentId) params.set('departmentId', departmentId);
    if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
    return `/api/reports/monthly?${params.toString()}`;
  }, [month, departmentId, debouncedSearch]);

  function openCellModal(employee: ReportRow['employee'], cell: ReportDayCell) {
    setSelectedCell({ employee, cell });
    setDetail(null);
    if (cell.logId) {
      setDetailLoading(true);
      fetch(`/api/attendance/${cell.logId}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((j) => {
          if (j?.ok) setDetail(j.data);
        })
        .finally(() => setDetailLoading(false));
    } else {
      setDetailLoading(false);
    }
  }

  function changeMonth(nextMonth: string) {
    setLoading(true);
    setMonth(nextMonth);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Laporan Absensi Bulanan
          </h1>
          <p className="text-sm text-slate-500">
            Kalender kehadiran bulanan (Senin–Sabtu default, terintegrasi tanggal
            merah Indonesia) &amp; kalender log per karyawan
          </p>
        </div>
        <a
          href={exportCsvUrl}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 w-fit"
        >
          <Download className="h-4 w-4" />
          Export CSV Rekap
        </a>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => changeMonth(shiftMonth(month, -1))}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
            title="Bulan sebelumnya"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="month"
            value={month}
            onChange={(e) => {
              if (e.target.value) changeMonth(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-800"
          />
          <button
            type="button"
            onClick={() => changeMonth(shiftMonth(month, 1))}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
            title="Bulan berikutnya"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="ml-1 text-xs font-semibold text-slate-600">
            {formatMonthLabel(month)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama / NIK..."
              className="w-44 rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          <select
            value={departmentId}
            onChange={(e) => {
              setLoading(true);
              setDepartmentId(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          >
            <option value="">Semua Departemen</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('monthly')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition ${
                viewMode === 'monthly'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Kalender Bulanan
            </button>
            <button
              type="button"
              onClick={() => setViewMode('employee')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition ${
                viewMode === 'employee'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <UserRound className="h-3.5 w-3.5" />
              Per Karyawan
            </button>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-slate-600">Legenda:</span>
        {(
          (viewMode === 'monthly'
            ? ['ON_TIME', 'LATE', 'WFA', 'HOLIDAY', 'OFF']
            : ['ON_TIME', 'LATE', 'WFA', 'LEAVE', 'HOLIDAY', 'OFF', 'ABSENT']) as CellKind[]
        ).map((kind) => (
          <span
            key={kind}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-700"
          >
            <span className={`h-2.5 w-2.5 rounded-full ${KIND_META[kind].dotClass}`} />
            {KIND_META[kind].label}
          </span>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Memuat laporan bulanan...
        </div>
      ) : !report || report.rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-400">
          Tidak ada data karyawan untuk filter bulan ini.
        </div>
      ) : viewMode === 'monthly' ? (
        /* =========================================================
           VIEW 1: KALENDER BULANAN (Hanya staff yang datang/absen)
           ========================================================= */
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm overflow-x-auto">
          <div className="min-w-[820px]">
            <div className="grid grid-cols-7 gap-2 pb-2 text-center text-xs font-semibold">
              {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d, idx) => (
                <div
                  key={d}
                  className={`py-1 ${idx === 6 ? 'text-rose-600' : 'text-slate-600'}`}
                >
                  {d}
                </div>
              ))}
            </div>

            <div className="space-y-2">
              {monthCalendarWeeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-cols-7 gap-2">
                  {week.map((dateStr, cIdx) => {
                    if (!dateStr) {
                      return (
                        <div
                          key={`empty-${wIdx}-${cIdx}`}
                          className="min-h-[140px] rounded-xl border border-dashed border-slate-100 bg-slate-50/40"
                        />
                      );
                    }

                    const dow = getJakartaDayOfWeek(
                      new Date(`${dateStr}T12:00:00+07:00`)
                    );
                    const isWeekend = dow === 7;
                    const holidayName = holidayMap.get(dateStr) ?? null;
                    const isToday = dateStr === report.today;
                    const entries = attendedByDate.get(dateStr) ?? [];
                    const lateCount = entries.filter(
                      (e) => e.cell.kind === 'LATE'
                    ).length;

                    const cellBg = holidayName
                      ? 'bg-rose-50/70 border-rose-200'
                      : isWeekend
                        ? 'bg-slate-50 border-slate-200'
                        : 'bg-white border-slate-200';

                    return (
                      <div
                        key={dateStr}
                        className={`flex min-h-[140px] flex-col rounded-xl border p-2 ${cellBg} ${
                          isToday ? 'ring-2 ring-blue-500' : ''
                        }`}
                      >
                        {/* Date Header */}
                        <div className="mb-1.5 flex items-start justify-between gap-1">
                          <span
                            className={`text-xs font-bold ${
                              holidayName || isWeekend
                                ? 'text-rose-600'
                                : isToday
                                  ? 'text-blue-700'
                                  : 'text-slate-800'
                            }`}
                          >
                            {Number(dateStr.slice(8, 10))}
                          </span>

                          {entries.length > 0 && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                lateCount > 0
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {entries.length} hadir
                              {lateCount > 0 ? ` • ${lateCount} telat` : ''}
                            </span>
                          )}
                        </div>

                        {/* National Holiday Badge */}
                        {holidayName && (
                          <div className="mb-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-rose-800">
                            {holidayName}
                          </div>
                        )}

                        {/* Attended Staff List */}
                        {entries.length > 0 ? (
                          <div className="flex max-h-40 flex-col gap-1 overflow-y-auto pr-0.5">
                            {entries.map(({ employee, cell }) => {
                              const meta = KIND_META[cell.kind];
                              return (
                                <button
                                  key={`${dateStr}-${employee.id}`}
                                  type="button"
                                  onClick={() => openCellModal(employee, cell)}
                                  title={`${employee.fullName} (${meta.label})`}
                                  className={`w-full rounded-lg border px-1.5 py-1 text-left transition ${meta.cellClass}`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="truncate text-[10px] font-bold">
                                      {employee.fullName}
                                    </span>
                                    {cell.kind === 'LATE' && cell.lateMinutes > 0 && (
                                      <span className="shrink-0 rounded bg-amber-200 px-1 text-[8px] font-bold text-amber-900">
                                        +{cell.lateMinutes}m
                                      </span>
                                    )}
                                    {cell.kind === 'WFA' && (
                                      <span className="shrink-0 text-[8px] font-bold text-sky-700">
                                        WFA
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[9px] font-medium opacity-80">
                                    {cell.checkInTime ?? '-'} –{' '}
                                    {cell.checkOutTime ?? '—'}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        ) : !holidayName && !isWeekend ? (
                          <p className="mt-auto text-[10px] text-slate-300">
                            {dateStr < report.today ? 'Tidak ada hadir' : ''}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
            Menampilkan <strong>hanya staff yang datang/absen</strong> pada setiap
            tanggal. Klik kartu nama untuk melihat detail jam, lokasi GPS, dan selfie
            (atau pindah ke Kalender Per Karyawan).
          </div>
        </div>
      ) : (
        /* ====================================
           VIEW 2: KALENDER LOG PER KARYAWAN
           ==================================== */
        activeEmployeeRow && (
          <div className="space-y-4">
            {/* Employee Picker */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-xs font-semibold text-slate-600">
                  Pilih Karyawan:
                </label>
                <select
                  value={activeEmployeeRow.employee.id}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-900"
                >
                  {report.rows.map((r) => (
                    <option key={r.employee.id} value={r.employee.id}>
                      {r.employee.fullName} ({r.employee.nik}) —{' '}
                      {r.employee.department.name}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-slate-500">
                {activeEmployeeRow.employee.position} •{' '}
                {activeEmployeeRow.employee.department.name}
              </p>
            </div>

            {/* Monthly Summary KPIs */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                <p className="text-xs font-medium text-emerald-700">Total Hadir</p>
                <p className="mt-1 text-2xl font-bold text-emerald-900">
                  {activeEmployeeRow.summary.presentDays}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-xs font-medium text-slate-500">Tepat Waktu</p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {activeEmployeeRow.summary.onTimeDays}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                <p className="text-xs font-medium text-amber-800">Terlambat</p>
                <p className="mt-1 text-2xl font-bold text-amber-900">
                  {activeEmployeeRow.summary.lateDays}
                </p>
                <p className="text-[11px] text-amber-700">
                  {activeEmployeeRow.summary.totalLateMinutes} menit
                </p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5">
                <p className="text-xs font-medium text-sky-700">WFA</p>
                <p className="mt-1 text-2xl font-bold text-sky-900">
                  {activeEmployeeRow.summary.wfaDays}
                </p>
              </div>
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3.5">
                <p className="text-xs font-medium text-indigo-700">Cuti / Izin</p>
                <p className="mt-1 text-2xl font-bold text-indigo-900">
                  {activeEmployeeRow.summary.leaveDays}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5">
                <p className="text-xs font-medium text-rose-700">Alpha</p>
                <p className="mt-1 text-2xl font-bold text-rose-800">
                  {activeEmployeeRow.summary.absentDays}
                </p>
                <p className="text-[11px] text-slate-500">
                  Kerja: {(activeEmployeeRow.summary.totalWorkMinutes / 60).toFixed(1)} jam
                </p>
              </div>
            </div>

            {/* Employee Calendar Grid */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm overflow-x-auto">
              <div className="min-w-[640px]">
                <div className="grid grid-cols-7 gap-2 pb-2 text-center text-xs font-semibold">
                  {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d, idx) => (
                    <div
                      key={d}
                      className={`py-1 ${idx === 6 ? 'text-rose-600' : 'text-slate-600'}`}
                    >
                      {d}
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  {employeeCalendarWeeks.map((week, wIdx) => (
                    <div key={wIdx} className="grid grid-cols-7 gap-2">
                      {week.map((cell, cIdx) => {
                        if (!cell) {
                          return (
                            <div
                              key={`empty-${wIdx}-${cIdx}`}
                              className="h-28 rounded-xl border border-dashed border-slate-100 bg-slate-50/40"
                            />
                          );
                        }
                        const meta = KIND_META[cell.kind];
                        const isToday = cell.date === report.today;
                        const clickable =
                          cell.logId !== null ||
                          cell.kind === 'LEAVE' ||
                          cell.kind === 'HOLIDAY' ||
                          cell.kind === 'ABSENT';

                        return (
                          <button
                            key={cell.date}
                            type="button"
                            disabled={!clickable}
                            onClick={() =>
                              clickable &&
                              openCellModal(activeEmployeeRow.employee, cell)
                            }
                            className={`flex h-28 flex-col justify-between rounded-xl border p-2 text-left transition ${meta.cellClass} ${
                              isToday ? 'ring-2 ring-blue-500' : ''
                            } ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <span className="text-xs font-bold">
                                {Number(cell.date.slice(8, 10))}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${meta.badgeClass}`}
                              >
                                {cell.kind === 'LEAVE'
                                  ? LEAVE_LABEL[cell.leaveType ?? ''] ?? 'Cuti'
                                  : cell.kind === 'ON_TIME'
                                    ? 'Hadir'
                                    : cell.kind === 'LATE'
                                      ? `Telat +${cell.lateMinutes}m`
                                      : cell.kind === 'HOLIDAY'
                                        ? 'Libur'
                                        : cell.kind === 'ABSENT'
                                          ? 'Alpha'
                                          : cell.kind === 'FUTURE'
                                            ? '-'
                                            : cell.kind}
                              </span>
                            </div>

                            {cell.logId ? (
                              <div className="space-y-0.5 text-[11px]">
                                <p className="font-bold">
                                  In: {cell.checkInTime ?? '-'}
                                </p>
                                <p className="opacity-85">
                                  Out: {cell.checkOutTime ?? '—'}
                                </p>
                                {cell.shiftName && (
                                  <p className="truncate text-[10px] opacity-70">
                                    {cell.shiftName}
                                  </p>
                                )}
                              </div>
                            ) : cell.kind === 'HOLIDAY' ? (
                              <p className="line-clamp-2 text-[10px] font-medium text-rose-700">
                                {cell.holidayName}
                              </p>
                            ) : cell.kind === 'LEAVE' ? (
                              <p className="line-clamp-2 text-[10px] text-indigo-700">
                                {cell.leaveReason}
                              </p>
                            ) : cell.shiftName ? (
                              <p className="truncate text-[10px] text-slate-400">
                                {cell.shiftName}
                              </p>
                            ) : (
                              <span />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )
      )}

      {/* Detail Modal (Lazy-loaded selfie) */}
      {selectedCell && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-bold text-slate-900">
                  {selectedCell.employee.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedCell.employee.nik} • {selectedCell.employee.department.name} •{' '}
                  {formatDateID(selectedCell.cell.date)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    KIND_META[selectedCell.cell.kind].badgeClass
                  }`}
                >
                  {KIND_META[selectedCell.cell.kind].label}
                </span>
                {selectedCell.cell.shiftName && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    Shift: {selectedCell.cell.shiftName}
                    {selectedCell.cell.shiftTime
                      ? ` (${selectedCell.cell.shiftTime})`
                      : ''}
                  </span>
                )}
              </div>
              {viewMode === 'monthly' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEmpId(selectedCell.employee.id);
                    setViewMode('employee');
                    setSelectedCell(null);
                  }}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Lihat Kalender Karyawan →
                </button>
              )}
            </div>

            {selectedCell.cell.kind === 'HOLIDAY' && (
              <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
                Hari Libur Nasional: <strong>{selectedCell.cell.holidayName}</strong>
              </p>
            )}

            {selectedCell.cell.kind === 'LEAVE' && (
              <div className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-900 space-y-1">
                <p className="font-semibold">
                  {LEAVE_LABEL[selectedCell.cell.leaveType ?? ''] ?? 'Cuti'} Disetujui
                </p>
                <p className="text-xs">{selectedCell.cell.leaveReason}</p>
              </div>
            )}

            {selectedCell.cell.kind === 'ABSENT' && !selectedCell.cell.logId && (
              <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
                Tidak ada log absensi atau pengajuan cuti/izin yang disetujui pada hari
                kerja ini.
              </p>
            )}

            {selectedCell.cell.logId && (
              <>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-xs text-slate-500">Check-In</p>
                    <p className="text-base font-bold text-slate-900">
                      {selectedCell.cell.checkInTime ?? '-'}
                    </p>
                    {selectedCell.cell.lateMinutes > 0 && (
                      <p className="text-xs font-semibold text-amber-700">
                        Telat {selectedCell.cell.lateMinutes} menit
                      </p>
                    )}
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <p className="text-xs text-slate-500">Check-Out</p>
                    <p className="text-base font-bold text-slate-900">
                      {selectedCell.cell.checkOutTime ?? 'Belum Check-Out'}
                    </p>
                    <p className="text-xs text-slate-500">
                      Durasi: {formatDuration(selectedCell.cell.workDurationMinutes)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  <span>
                    {selectedCell.cell.locationName ?? 'Lokasi GPS'}
                    {selectedCell.cell.distanceMeters !== null
                      ? ` (${selectedCell.cell.distanceMeters}m)`
                      : ''}
                  </span>
                </div>

                {selectedCell.cell.notes && (
                  <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                    Catatan: {selectedCell.cell.notes}
                  </p>
                )}

                {detailLoading ? (
                  <div className="flex items-center justify-center py-6 text-xs text-slate-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Memuat foto selfie...
                  </div>
                ) : (
                  detail && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <p className="mb-1 text-xs font-medium text-slate-600">
                          Selfie Check-In ({formatTimeID(detail.checkInAt)})
                        </p>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={detail.checkInSelfie}
                          alt="Selfie Check-In"
                          className="aspect-video w-full rounded-xl border border-slate-200 object-cover"
                        />
                      </div>
                      {detail.checkOutSelfie && (
                        <div>
                          <p className="mb-1 text-xs font-medium text-slate-600">
                            Selfie Check-Out (
                            {detail.checkOutAt ? formatTimeID(detail.checkOutAt) : '-'})
                          </p>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={detail.checkOutSelfie}
                            alt="Selfie Check-Out"
                            className="aspect-video w-full rounded-xl border border-slate-200 object-cover"
                          />
                        </div>
                      )}
                    </div>
                  )
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
